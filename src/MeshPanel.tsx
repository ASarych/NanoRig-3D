import React, { useRef, useState } from 'react';
import { Download, FileUp, RotateCcw, Upload, X } from 'lucide-react';
import { faceKnobs, knobs, type Edit } from './mesh';
import { StudioSlider } from './StudioSlider';

const labels = {
  static: 'Статичный меш',
  rig: 'Авториг (поза покоя)',
  idle: 'Стойка',
  relaxed: 'Прогулка',
  walk: 'Обычный шаг',
  march: 'Марш',
  sway: 'От бедра',
  swagger: 'Вразвалку',
  jog: 'Трусца',
  run: 'Бег',
  sprint: 'Спринт',
  tpose: 'T-поза',
  combatIdle: 'Боевая стойка',
  jump: 'Прыжок',
  turnLeft: 'Поворот влево',
  turnRight: 'Поворот вправо',
};
const nonLocomotion = new Set<string>([
  'static',
  'rig',
  'idle',
  'tpose',
  'combatIdle',
  'jump',
  'turnLeft',
  'turnRight',
]);
// Increments on every file pick, so only the newest read is applied.
let loadSeq = 0;

const knobLabels = ['Рост', 'Ширина', 'Глубина', 'Голова', 'Плечи', 'Грудь', 'Талия', 'Бёдра', 'Ноги'];

type FaceKnob = (typeof faceKnobs)[number];
const FACE_GROUPS: { title: string; items: { key: FaceKnob; label: string }[] }[] = [
  {
    title: 'Глаза и брови',
    items: [
      { key: 'eyeSize', label: 'Размер глаз' },
      { key: 'eyeSpacing', label: 'Расстояние глаз' },
      { key: 'eyeHeight', label: 'Высота глаз' },
      { key: 'browRidge', label: 'Надбровные дуги' },
    ],
  },
  {
    title: 'Нос',
    items: [
      { key: 'noseLength', label: 'Длина носа' },
      { key: 'noseWidth', label: 'Ширина носа' },
      { key: 'noseBridge', label: 'Выступ носа' },
    ],
  },
  {
    title: 'Рот и губы',
    items: [
      { key: 'mouthWidth', label: 'Ширина рта' },
      { key: 'lipFullness', label: 'Полнота губ' },
      { key: 'mouthCurve', label: 'Уголки рта / улыбка' },
    ],
  },
  {
    title: 'Скулы и челюсть',
    items: [
      { key: 'cheekbones', label: 'Скулы' },
      { key: 'jawWidth', label: 'Ширина челюсти' },
    ],
  },
];

export type Mode = keyof typeof labels;
export type BoneStandard = 'nanorig' | 'mixamo' | 'ue' | 'unity';
export type Gait = { stride: number; seconds: number; profile: string; bow: number; hipSwing: number };
export type Equipment = boolean | Record<string, number>;
export type EquipmentPart = { id: string; kind: string; vertices: number; stiffness: number };
export type RigidAttachRule = { bone: string; patch?: string; box?: number[] };
export type RigConfig = {
  jointOffsets?: Record<string, number[]>;
  rigidAttach?: RigidAttachRule[];
  bones?: BoneStandard;
};
export type AuditHotspot = { bone: string; patch: string | null; count: number; maxStretch: number };
export type AuditReport = {
  ok: boolean;
  maxEdgeStretch: number;
  p99EdgeStretch: number;
  footFloorPenetrationMm: number;
  limbTorsoCollision: number;
  jointSymmetryDelta: number;
  worstSymBone: string;
  worst: { clip: string; frame: number; bone: string; patch: string | null; at: number[]; stretch: number };
  hotspots: AuditHotspot[];
  warnings: string[];
};
export type SheetOptions = {
  overlay?: 'none' | 'stretch' | 'skeleton' | 'equipment';
  profile?: string;
  width?: number;
  height?: number;
};
export type MeshState = Gait & {
  mode: Mode;
  name: string;
  vertices: number;
  triangles: number;
  edit: Edit;
  warning: string;
  equipment: Equipment;
  equipmentParts?: EquipmentPart[];
  highlighted: string | null;
  bones: BoneStandard;
  hasTextures: boolean;
  jointOffsets?: Record<string, number[]>;
  rigidAttach?: RigidAttachRule[];
  audit?: AuditReport | null;
  heatmap: boolean;
};
export type MeshAPI = {
  load: (buffer: ArrayBuffer, name?: string) => MeshState;
  read: () => MeshState | null;
  patch: (delta: Edit) => MeshState;
  apply: (edit: Edit) => MeshState;
  motion: (mode: Mode, settings?: Partial<Gait>) => MeshState;
  equipment: (settings?: Equipment) => MeshState;
  highlight: (id: string | null) => MeshState;
  rigConfig: (config: RigConfig) => MeshState;
  audit: (opts?: { modes?: string[]; profile?: string }) => AuditReport;
  heatmap: (on?: boolean) => MeshState;
  sheet: (mode?: Mode, opts?: SheetOptions) => string;
  library: (profile?: string, opts?: { includeExtra?: boolean; bones?: BoneStandard }) => ArrayBuffer;
  exportGLB: (bones?: BoneStandard) => ArrayBuffer;
  close: () => void;
};

type MeshTab = 'body' | 'face' | 'rig' | 'check';

export function MeshPanel({
  state,
  onFocusFace,
}: {
  state: MeshState;
  onFocusFace?: (focus: boolean) => void;
}) {
  const [tab, setTab] = useState<MeshTab>('body');
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const api = () => {
    const mesh = window.nanoRig?.mesh;
    if (!mesh) throw Error('Вьюпорт ещё не готов');
    return mesh;
  };
  const run = async (fn: () => Promise<void>) => {
    try {
      setError('');
      await fn();
    } catch (e) {
      setError(String(e));
    }
  };
  function download(ext: string, data: ArrayBuffer | string, suffix = '-edit') {
    const link = document.createElement('a');
    link.href = typeof data === 'string' && data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data]));
    link.download = state.name.replace(/\.glb$/i, '') + suffix + '.' + ext;
    link.click();
    if (!link.href.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  // Synchronous handlers report errors in the panel instead of the console.
  const act = (fn: () => void) => void run(async () => fn());
  const change = (mode: Mode, settings?: Partial<Gait>) =>
    void run(async () => {
      api().motion(mode, settings);
    });
  const selectTab = (next: MeshTab) => {
    setTab(next);
    if (next === 'face' && tab !== 'face') onFocusFace?.(true);
    else if (next !== 'face' && tab === 'face') onFocusFace?.(false);
  };
  const resetBody = () => {
    const next: Edit = { ...state.edit };
    for (const k of knobs) delete next[k];
    act(() => api().apply(next));
  };
  const resetFace = () => {
    const next: Edit = { ...state.edit };
    for (const k of faceKnobs) delete next[k];
    act(() => api().apply(next));
  };
  const activeMode = !['static', 'rig'].includes(state.mode) ? state.mode : 'walk';

  return (
    <div className="flex flex-col h-full min-h-0">
      <input
        hidden
        type="file"
        accept=".glb"
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f)
            void run(async () => {
              const a = api(), id = ++loadSeq;
              const b = await f.arrayBuffer();
              // A later pick wins even if this larger file finishes reading last.
              if (id === loadSeq && window.nanoRig?.mesh === a) a.load(b, f.name);
            });
        }}
      />

      {/* File header */}
      <div className="px-4 py-3 border-b border-white/8 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate" title={state.name}>
            {state.name}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400 font-mono-num">
            {state.vertices.toLocaleString('ru-RU')} вершин · {state.triangles.toLocaleString('ru-RU')} трис.
            {state.hasTextures ? ' · PBR' : ''}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => file.current?.click()}
            title="Загрузить другой GLB"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => act(() => api().close())}
            title="Закрыть GLB и вернуться к пресетам"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="px-4 py-2 border-b border-white/8 grid grid-cols-4 gap-1">
        {(
          [
            { id: 'body', label: 'Тело' },
            { id: 'face', label: 'Лицо' },
            { id: 'rig', label: 'Риг' },
            { id: 'check', label: 'Аудит' },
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

      {/* Body */}
      <div className="flex-1 overflow-y-auto studio-scroll px-4 py-4 space-y-4">
        {error && (
          <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-400/25 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        {state.warning && (
          <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2">
            {state.warning}
          </p>
        )}

        {tab === 'body' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">Пропорции тела</h3>
              <button
                type="button"
                onClick={resetBody}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Сбросить</span>
              </button>
            </div>
            <div className="space-y-1">
              {knobs.map((k, i) => (
                <StudioSlider
                  key={k}
                  label={knobLabels[i]}
                  value={state.edit[k] ?? 0}
                  min={-1}
                  max={1}
                  step={0.01}
                  defaultValue={0}
                  onChange={(v) => act(() => api().patch({ [k]: v }))}
                />
              ))}
            </div>
          </div>
        )}

        {tab === 'face' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">Черты лица (GLB)</h3>
              <button
                type="button"
                onClick={resetFace}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Сбросить лицо</span>
              </button>
            </div>
            {FACE_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1 pt-2 first:pt-0 border-t first:border-t-0 border-white/8">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  {group.title}
                </div>
                {group.items.map(({ key, label }) => (
                  <StudioSlider
                    key={key}
                    label={label}
                    value={state.edit[key] ?? 0}
                    min={-1}
                    max={1}
                    step={0.01}
                    defaultValue={0}
                    onChange={(v) => act(() => api().patch({ [key]: v }))}
                  />
                ))}
              </div>
            ))}
          </div>
        )}

        {tab === 'rig' && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-slate-400">Режим / Анимация</span>
                <select
                  aria-label="Анимация"
                  className="rounded-lg border border-white/10 bg-[#171c26] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
                  value={state.mode}
                  onChange={(e) => change(e.target.value as Mode)}
                >
                  {Object.entries(labels).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-slate-400">Профиль походки</span>
                  <select
                    aria-label="Профиль движения"
                    className="rounded-lg border border-white/10 bg-[#171c26] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
                    value={state.profile}
                    onChange={(e) => change(state.mode, { profile: e.target.value })}
                  >
                    <option value="neutral">Нейтральный</option>
                    <option value="female">Женский</option>
                    <option value="male">Мужской</option>
                    <option value="dwarf">Дворф</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-slate-400">Имена костей</span>
                  <select
                    aria-label="Стандарт костей"
                    className="rounded-lg border border-white/10 bg-[#171c26] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
                    value={state.bones}
                    onChange={(e) =>
                      void run(async () => {
                        api().rigConfig({ bones: e.target.value as BoneStandard });
                      })
                    }
                  >
                    <option value="nanorig">NanoRig</option>
                    <option value="mixamo">Mixamo</option>
                    <option value="ue">Unreal Engine</option>
                    <option value="unity">Unity</option>
                  </select>
                </label>
              </div>
            </div>

            {!['static', 'rig'].includes(state.mode) && (
              <div className="pt-3 border-t border-white/8 space-y-1">
                <h3 className="text-xs font-semibold text-slate-200 mb-1">Настройки движения</h3>
                {(['stride', 'seconds', 'hipSwing', 'bow'] as const).map((k, i) => {
                  const fast = ['jog', 'run', 'sprint'].includes(state.mode);
                  const onlySeconds = nonLocomotion.has(state.mode);
                  if (onlySeconds && k !== 'seconds') return null;
                  const minVal = [0.2, onlySeconds ? 0.4 : fast ? 0.5 : 0.6, 0, 0][i];
                  const maxVal = [fast ? 1.4 : 0.8, onlySeconds ? 6 : 2, 2, 1][i];
                  return (
                    <StudioSlider
                      key={k}
                      label={['Размах шага', 'Длительность цикла, с', 'Качание таза', 'Разворот коленей'][i]}
                      value={state[k]}
                      min={minVal}
                      max={maxVal}
                      step={0.01}
                      format={(v) => (k === 'seconds' ? `${v.toFixed(2)} с` : v.toFixed(2))}
                      onChange={(v) => change(state.mode, { [k]: v })}
                    />
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-white/8 space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">Пакетный экспорт анимаций</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void run(async () => download('glb', api().library(undefined, { bones: state.bones }), '-lib9'))
                  }
                  className="px-3 py-2 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors cursor-pointer"
                >
                  9 клипов (GLB)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void run(async () =>
                      download('glb', api().library(undefined, { includeExtra: true, bones: state.bones }), '-lib14')
                    )
                  }
                  className="px-3 py-2 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors cursor-pointer"
                >
                  Все 14 клипов (GLB)
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'check' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">Проверка рига и деформаций</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void run(async () => {
                      api().audit();
                    })
                  }
                  className="px-3 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  Запустить аудит
                </button>
                <button
                  type="button"
                  aria-pressed={state.heatmap}
                  onClick={() =>
                    void run(async () => {
                      api().heatmap(!state.heatmap);
                    })
                  }
                  className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    state.heatmap
                      ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                      : 'bg-white/6 hover:bg-white/12 text-slate-200'
                  }`}
                >
                  Теплокарта растяж.
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  void run(async () =>
                    download('png', api().sheet(activeMode, { overlay: state.heatmap ? 'stretch' : 'none' }), '-sheet')
                  )
                }
                className="w-full px-3 py-2 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors cursor-pointer"
              >
                Скачать контакт-лист 2×4 (PNG)
              </button>

              {state.audit && (
                <div
                  className={`rounded-lg border px-3 py-2.5 text-xs space-y-1 ${
                    state.audit.ok
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                      : 'border-amber-400/35 bg-amber-500/10 text-amber-100'
                  }`}
                >
                  <div className="font-semibold">
                    {state.audit.ok ? 'Аудит пройден' : 'Есть замечания по ригу'}
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono-num">
                    Макс. растяж.: {(state.audit.maxEdgeStretch * 100).toFixed(1)}% · p99:{' '}
                    {(state.audit.p99EdgeStretch * 100).toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono-num">
                    Пол: {state.audit.footFloorPenetrationMm} мм · симметрия:{' '}
                    {(state.audit.jointSymmetryDelta * 1000).toFixed(1)} мм ({state.audit.worstSymBone})
                  </div>
                  {state.audit.warnings.length > 0 && (
                    <ul className="pt-1 list-disc pl-4 text-[11px] text-amber-200 space-y-0.5">
                      {state.audit.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/8 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Жёсткость экипировки</h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void run(async () => { api().equipment(); })}
                    className="px-2 py-1 rounded bg-white/6 hover:bg-white/12 text-[11px] text-slate-200 cursor-pointer"
                  >
                    Найти
                  </button>
                  <button
                    type="button"
                    onClick={() => void run(async () => { api().equipment(true); })}
                    className="px-2 py-1 rounded bg-white/6 hover:bg-white/12 text-[11px] text-slate-200 cursor-pointer"
                  >
                    Авто
                  </button>
                  <button
                    type="button"
                    onClick={() => void run(async () => { api().equipment(false); })}
                    className="px-2 py-1 rounded bg-white/6 hover:bg-white/12 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Выкл.
                  </button>
                </div>
              </div>

              {state.equipmentParts && state.equipmentParts.length > 0 ? (
                <div className="space-y-1.5">
                  {state.equipmentParts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-2 rounded-lg bg-white/4 px-2.5 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        className={`flex-1 min-w-0 text-left truncate cursor-pointer ${
                          state.highlighted === p.id ? 'text-amber-400 font-semibold' : 'text-slate-200'
                        }`}
                        aria-pressed={state.highlighted === p.id}
                        title={`${p.id} (${p.kind}, ${p.vertices} вершин)`}
                        onClick={() =>
                          void run(async () => {
                            api().highlight(state.highlighted === p.id ? null : p.id);
                          })
                        }
                      >
                        {p.id}{' '}
                        <span className="text-[11px] text-slate-400">
                          ({p.kind}, {p.vertices})
                        </span>
                      </button>
                      <input
                        key={p.stiffness}
                        aria-label={p.id}
                        className="w-16 rounded border border-white/10 bg-[#171c26] px-1.5 py-1 text-right font-mono-num text-[11px] text-slate-100"
                        type="number"
                        min="0"
                        max="1"
                        step="0.05"
                        defaultValue={p.stiffness}
                        onBlur={(e) => {
                          const v = e.currentTarget.valueAsNumber;
                          if (Number.isFinite(v) && v >= 0 && v <= 1 && v !== p.stiffness) {
                            void run(async () => {
                              api().equipment({
                                ...(typeof state.equipment === 'object' ? state.equipment : {}),
                                [p.id]: v,
                              });
                            });
                          } else {
                            e.currentTarget.value = String(p.stiffness);
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Нажмите «Найти», чтобы определить жёсткие элементы экипировки на меше.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer export actions */}
      <div className="px-4 py-3 border-t border-white/8 space-y-2 bg-[#0e1219]">
        <button
          type="button"
          onClick={() => act(() => download('glb', api().exportGLB(state.bones)))}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0c0e12] font-semibold py-2 px-3 text-xs transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Скачать GLB ({state.bones})</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              download(
                'json',
                JSON.stringify({
                  edit: state.edit,
                  mode: state.mode,
                  profile: state.profile,
                  hipSwing: state.hipSwing,
                  bow: state.bow,
                  stride: state.stride,
                  seconds: state.seconds,
                  bones: state.bones === 'nanorig' ? undefined : state.bones,
                  equipment: state.equipment === true ? undefined : state.equipment,
                  jointOffsets: state.jointOffsets,
                  rigidAttach: state.rigidAttach,
                })
              )
            }
            className="flex items-center justify-center gap-1.5 rounded-lg bg-white/6 hover:bg-white/12 py-1.5 px-2 text-xs text-slate-200 transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>Рецепт JSON</span>
          </button>

          <label className="flex items-center justify-center gap-1.5 rounded-lg bg-white/6 hover:bg-white/12 py-1.5 px-2 text-xs text-slate-200 transition-colors cursor-pointer">
            <FileUp className="w-3 h-3" />
            <span>Открыть JSON</span>
            <input
              type="file"
              hidden
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f)
                  void run(async () => {
                    const a = api(), id = ++loadSeq;
                    const x = JSON.parse(await f.text());
                    if (id !== loadSeq || window.nanoRig?.mesh !== a) return;
                    if (x?.edit && x.mode) {
                      if (x.bones || x.jointOffsets || x.rigidAttach) {
                        a.rigConfig({ bones: x.bones, jointOffsets: x.jointOffsets, rigidAttach: x.rigidAttach });
                      }
                      if (x.equipment !== undefined || state.equipment !== true) {
                        a.equipment(x.equipment === undefined ? true : x.equipment);
                      }
                      a.motion(x.mode, x);
                      a.apply(x.edit);
                    } else {
                      a.apply(x);
                    }
                  });
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
