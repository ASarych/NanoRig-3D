import {bindBody,motionClip,rigGLB,library,defaults,allMotions,builds,auditRig,boneStandards} from './rig.mjs';
import {cleanMesh} from './mesh';
import {MeshPanel,type AuditReport,type BoneStandard,type MeshAPI,type MeshState,type Mode} from './MeshPanel';
import {AnatomyPanel} from './AnatomyPanel';
import {
  FEMALE_90_60_90_PARAMS,
  exportAnatomyGLB,
  type AnatomyParams,
  type AnatomyQAReport,
} from './anatomy';
import {
  commandForPatch,
  commandForReference,
  editAnatomy,
  readRecipe,
  runAnatomy,
  sameAnatomy,
  type AnatomyCommand,
  type AnatomyRecipe,
  type AnatomyRequest,
} from './anatomyRecipe';
import { inspectAnatomy } from './anatomyAgent';
import { inspectFace } from './anatomyFace';
import {
  DEFAULT_HUMAN_APPEARANCE,
  SkinnedAnatomyHuman,
  type AnatomyReceipt,
  type HumanAppearance,
  type OuterBodyMetrics,
} from './anatomyScene';
import type { AnatomyComputeStage } from './anatomyPayload';
import type { AnatomyWorkerRequest, AnatomyWorkerResponse } from './anatomyWorker';
import {StudioSlider} from './StudioSlider';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Bone,
  Camera,
  Download,
  Grid3X3,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  Shuffle,
  Sliders,
  Upload,
} from 'lucide-react';
import {
  AppearanceConfig,
  RigInstance,
  SPECIES_META,
  SpeciesId,
  createSpeciesRig,
} from './creatures';
import { DEFAULT_FACE_MORPHS, FaceMorphs } from './sculpt';
import {
  FaceMarking,
  createContactShadowTexture,
  createStonePedestalTextures,
} from './textures';

import { order, targets, type Portrait } from './portrait';

const ranges = {
  styleVariant: [0, 7], secondaryVariant: [0, 5], gearVariant: [0, 5], glasses: [0, 1],
  scale: [.78, 1.28], build: [.8, 1.3], shoulderWidth: [.82, 1.32], featureScale: [.7, 1.35],
  blush: [0, 1], freckles: [0, 1], stubble: [0, 1],
};
const colors = ['primaryColor', 'accentColor', 'eyeColor', 'secondaryColor'] as const;
type Look = Partial<Pick<AppearanceConfig, keyof typeof ranges | typeof colors[number]>> & {
  portrait?: Portrait | null;
  spots?: AppearanceConfig['spots'];
  faceMorphs?: Partial<FaceMorphs>;
};

function humanLook(base: AppearanceConfig, input: Look) {
  const patch = structuredClone(input);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('Expected look object');
  for (const [key, v] of Object.entries(patch)) {
    if (key === 'spots') {
      if (!Array.isArray(v) || v.length>48 || v.some(p=>!Array.isArray(p) || p.length!==3 ||
          !Array.from(p).every(Number.isFinite) || Math.hypot(p[0],p[1])>=1 || p[2]<=0 || p[2]>12))
        throw Error('Invalid spots');
    } else if (key === 'portrait') {
      if (v !== null) targets(v as Portrait);
    } else if (key === 'faceMorphs') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error(key);
      for (const [k, n] of Object.entries(v)) {
        if (!Object.hasOwn(base.faceMorphs, k) || typeof n !== 'number' || !(Math.abs(n) <= 1)) throw Error(k);
      }
    } else if (Object.hasOwn(ranges, key)) {
      const [lo, hi] = ranges[key as keyof typeof ranges];
      if (typeof v !== 'number' || !(v >= lo && v <= hi) || ((key.endsWith('Variant') || key === 'glasses') && !Number.isInteger(v)))
        throw Error(key);
    } else if (!colors.some(c => c === key) || typeof v !== 'string' || !/^#[\da-f]{6}$/i.test(v)) throw Error(key);
  }
  return {
    ...base, ...patch, portrait: patch.portrait === null ? undefined : patch.portrait ?? base.portrait,
    faceMorphs: patch.faceMorphs ? { ...base.faceMorphs, ...patch.faceMorphs } : base.faceMorphs,
  };
}

declare global {
  interface Window {
    nanoRig?: {
      mesh: MeshAPI;
      anatomy: {
        read: () => {
          state: AnatomyRecipe;
          params: AnatomyParams;
          appearance: HumanAppearance;
          qa: AnatomyQAReport | null;
          metrics: OuterBodyMetrics | null;
          receipt: AnatomyReceipt | null;
        };
        run: (request: AnatomyRequest) => ReturnType<typeof runAnatomy>;
        edit: (
          command: AnatomyCommand,
          opts?: { appearance?: Partial<HumanAppearance>; step?: number }
        ) => ReturnType<typeof editAnatomy> & { qa: AnatomyQAReport | null };
        apply: (
          patch: Partial<AnatomyParams>,
          opts?: { appearance?: Partial<HumanAppearance>; step?: number }
        ) => AnatomyQAReport;
        face: (weights?: boolean) => ReturnType<SkinnedAnatomyHuman['readFace']>;
        exportGLB: (layer?: 'skin' | 'bone' | 'face') => ArrayBuffer;
      };
      apply: (look: Look) => Record<string, number>;
      read: () => Look;
      view: (yaw?: number, pitch?: number, roll?: number) => string;
    };
  }
}

function PortraitEditor() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState('');
  const [json, setJson] = useState('');
  const [status, setStatus] = useState('');
  const [dots, setDots] = useState<[number, number][]>([]);
  const labels = ['левый зрачок', 'правый зрачок', 'кончик носа', 'левый угол рта', 'правый угол рта',
    'низ подбородка', 'левая скула', 'правая скула', 'левый угол челюсти', 'правый угол челюсти',
    'центр левой брови', 'центр правой брови'];
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  function update(next: typeof dots) {
    try {
      const look = JSON.parse(json);
      look.portrait = next.length ? Object.fromEntries(next.map((p, i) => [order[i], p])) : null;
      setJson(JSON.stringify(look));
      setDots(next);
      setStatus('');
    } catch (e) { setStatus(String(e)); }
  }
  function draw(yaw: number) {
    try {
      const api = window.nanoRig!;
      const errors = api.apply(JSON.parse(json));
      setPreview(api.view(yaw));
      setStatus(Object.keys(errors).length ? 'Отклонения в мм ' + JSON.stringify(errors) : 'Применено');
    } catch (e) { setStatus(String(e)); }
  }
  return <>
    <button className="rounded-lg bg-amber-300 px-3 py-1.5 text-sm text-black" onClick={() => {
      setJson(JSON.stringify(window.nanoRig!.read()));
      dialog.current?.showModal();
    }}>Портрет по фото</button>
    <dialog ref={dialog} className="m-auto w-[900px] rounded-xl bg-slate-900 p-5 text-sm text-white backdrop:bg-black/70"
      onClose={() => { setFile(undefined); setUrl(''); setPreview(''); setDots([]); setStatus(''); }}>
      <button className="float-right p-1" onClick={() => dialog.current?.close()}>Закрыть ×</button>
      <h2 className="mb-2 text-lg">Портрет по фото</h2>
      <p>Выберите анфас и отметьте 6–12 точек слева направо как на снимке. Или вставьте JSON агента.</p>
      <input className="my-2" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => {
        const f = e.target.files?.[0];
        if (f) { setFile(f); setDots([]); setPreview(''); setStatus(''); }
        e.target.value = '';
      }} />
      {url && <div>{dots.length + ' / 12 · '}{labels[dots.length] ?? 'Готово'}
        <button className="ml-3 underline" onClick={() => update(dots.slice(0,-1))}>Назад</button>
      </div>}
      <div className="my-2 flex items-center justify-center gap-2">
        {url && <div className="relative max-w-[48%]">
          <img src={url} alt="Анфас" draggable={false} className="block max-h-[45vh] cursor-crosshair" onClick={e => {
            if (dots.length >= labels.length) return;
            const r = e.currentTarget.getBoundingClientRect();
            update([...dots, [(e.clientX-r.left)/r.width*1000, (e.clientY-r.top)/r.width*1000]]);
          }} />
          {dots.map(([x,y],i) => <i key={i} className="pointer-events-none absolute size-2 -translate-1/2 rounded-full bg-amber-300 ring-1 ring-black"
            style={{left:x/10+'%',top:y/10+'%'}} />)}
        </div>}
        {preview && <img src={preview} alt="Модель" className="max-h-[45vh] max-w-[50%] object-contain" />}
      </div>
      <textarea className="h-20 w-full rounded bg-black/40 p-2 font-mono text-xs" aria-label="JSON портрета"
        value={json} onChange={e => { setJson(e.target.value); setDots([]); }} />
      <div className="flex flex-wrap gap-4 py-2 text-amber-300">
        {[0,45,90].map(a => <button key={a} onClick={() => draw(a)}>Применить · {a}°</button>)}
        <button onClick={() => { update([]); setPreview(''); }}>Очистить точки</button>
      </div>
      <p className="break-all text-xs" role="status">{status}</p>
    </dialog>
  </>;
}

type DockTab = 'look' | 'shape' | 'scene';
type LightingMood = 'forge' | 'studio' | 'sunset' | 'moon';
type CameraPreset = 'hero' | 'face' | 'torso' | 'profile';
type MorphGroupId = 'face' | 'eyes' | 'nose' | 'mouth' | 'ears';

const HUMAN_MORPH_GROUPS: { id: MorphGroupId; label: string; keys: (keyof FaceMorphs)[] }[] = [
  {
    id: 'face',
    label: 'Форма',
    keys: ['faceWidth', 'faceLength', 'templeWidth', 'cheekbones', 'cheekVolume', 'jawWidth', 'jawAngle', 'chinLength', 'chinWidth', 'chinDepth'],
  },
  {
    id: 'eyes',
    label: 'Глаза',
    keys: ['eyeSpacing', 'eyeWidth', 'eyeSize', 'eyeDepth', 'eyeSlant', 'lidFold', 'browHeight', 'browRidge'],
  },
  {
    id: 'nose',
    label: 'Нос',
    keys: ['noseSize', 'noseWidth', 'noseBridge', 'noseTip', 'noseCurve'],
  },
  {
    id: 'mouth',
    label: 'Губы',
    keys: ['mouthHeight', 'lipWidth', 'lipFullness', 'lipDepth', 'mouthCurve'],
  },
  {
    id: 'ears',
    label: 'Уши',
    keys: ['earSize', 'earAngle', 'gazeX', 'gazeY'],
  },
];

const NON_HUMANOID_PRESETS: { id: string; label: string; species: Exclude<SpeciesId, 'human'>; presetIndex: number }[] = [
  { id: 'winged-lava', label: 'Крылатый (лавовый)', species: 'dragon', presetIndex: 0 },
  { id: 'winged-armor', label: 'Крылатый (броня)', species: 'dragon', presetIndex: 2 },
  { id: 'quad-fast', label: 'Четвероногий (быстрый)', species: 'cat', presetIndex: 0 },
  { id: 'quad-dark', label: 'Четвероногий (грациозный)', species: 'cat', presetIndex: 3 },
  { id: 'quad-heavy', label: 'Четвероногий (массивный)', species: 'dog', presetIndex: 0 },
  { id: 'quad-guard', label: 'Четвероногий (боевой)', species: 'dog', presetIndex: 3 },
];

const LIGHTING_MOODS: Record<
  LightingMood,
  { label: string; bg: string; key: string; keyI: number; hemiSky: string; hemiGround: string; rim: string; rimI: number; fill: string; fillI: number }
> = {
  forge: {
    label: 'Тёмная кузня',
    bg: '#0c0e13',
    key: '#ffdfbe',
    keyI: 2.8,
    hemiSky: '#8baad9',
    hemiGround: '#241815',
    rim: '#6ab4ff',
    rimI: 2.1,
    fill: '#ff9652',
    fillI: 0.72,
  },
  studio: {
    label: 'Студия',
    bg: '#131720',
    key: '#fff6ea',
    keyI: 2.4,
    hemiSky: '#c4d8f2',
    hemiGround: '#282a32',
    rim: '#9ec4ff',
    rimI: 1.4,
    fill: '#d8e4ff',
    fillI: 0.65,
  },
  sunset: {
    label: 'Закат',
    bg: '#181114',
    key: '#ffaa6b',
    keyI: 2.9,
    hemiSky: '#7d88c4',
    hemiGround: '#331a16',
    rim: '#ff5e3a',
    rimI: 1.9,
    fill: '#8e62a8',
    fillI: 0.6,
  },
  moon: {
    label: 'Лунный свет',
    bg: '#090d16',
    key: '#c4deff',
    keyI: 2.2,
    hemiSky: '#5878a8',
    hemiGround: '#101522',
    rim: '#3ea6ff',
    rimI: 2.2,
    fill: '#5c6fa8',
    fillI: 0.55,
  },
};

const STORAGE_KEY = 'nanorig_rpg_configs_v4';

const FITZPATRICK_TONES = [
  { label: 'Скандинавская', hex: '#ecd0bd' },
  { label: 'Тёплая золотистая', hex: '#e2b997' },
  { label: 'Европейская', hex: '#d9a487' },
  { label: 'Оливковая', hex: '#c68f6c' },
  { label: 'Смуглая бронзовая', hex: '#8e5b3e' },
  { label: 'Тёмно-бронзовая', hex: '#6e432d' },
  { label: 'Глубокая тёмная', hex: '#5a3726' },
];

function loadSavedConfigs(): Record<SpeciesId, AppearanceConfig> {
  const defaults: Record<SpeciesId, AppearanceConfig> = {
    human: { ...SPECIES_META.human.presets[0].config, faceMorphs: { ...SPECIES_META.human.presets[0].config.faceMorphs } },
    cat: { ...SPECIES_META.cat.presets[0].config, faceMorphs: { ...SPECIES_META.cat.presets[0].config.faceMorphs } },
    dog: { ...SPECIES_META.dog.presets[0].config, faceMorphs: { ...SPECIES_META.dog.presets[0].config.faceMorphs } },
    dragon: { ...SPECIES_META.dragon.presets[0].config, faceMorphs: { ...SPECIES_META.dragon.presets[0].config.faceMorphs } },
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<SpeciesId, AppearanceConfig>>;
    (['human', 'cat', 'dog', 'dragon'] as SpeciesId[]).forEach((id) => {
      if (parsed[id]) {
        if (id === 'human' && parsed.human?.spots) humanLook(defaults.human,{spots:parsed.human.spots});
        if (id === 'human' && parsed.human?.portrait) targets(parsed.human.portrait);
        defaults[id] = {
          ...defaults[id],
          ...parsed[id],
          faceMorphs: { ...defaults[id].faceMorphs, ...(parsed[id]?.faceMorphs ?? {}) },
        };
      }
    });
  } catch {
    // Ignore storage errors
  }
  return defaults;
}

function getCameraCoords(species: SpeciesId, preset: CameraPreset): { pos: [number, number, number]; target: [number, number, number] } {
  const meta = SPECIES_META[species];
  const [hx, hy, hz] = meta.cameraPos;
  const [tx, ty, tz] = meta.cameraTarget;
  if (preset === 'face') {
    if (species === 'human') return { pos: [0, 1.63, 0.57], target: [0, 1.63, 0.04] };
    if (species === 'cat') return { pos: [0.30, 0.54, 0.80], target: [0, 0.46, 0.38] };
    if (species === 'dog') return { pos: [0.46, 0.88, 1.14], target: [0, 0.78, 0.58] };
    return { pos: [1.32, 2.24, 3.45], target: [0, 2.04, 2.18] };
  }
  if (preset === 'torso') {
    if (species === 'human') return { pos: [0.95, 1.44, 1.38], target: [0, 1.32, 0.02] };
    if (species === 'dragon') return { pos: [2.4, 1.85, 2.9], target: [0, 1.45, 0.75] };
    return { pos: [hx * 0.72, hy * 0.88, hz * 0.72], target: [tx, ty * 1.05, tz + 0.12] };
  }
  if (preset === 'profile') {
    const dist = Math.hypot(hx, hz);
    return { pos: [dist, hy * 0.92, tz], target: [tx, ty, tz] };
  }
  return { pos: [hx, hy, hz], target: [tx, ty, tz] };
}

export default function App() {
  const [meshState,setMeshState]=useState<MeshState|null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [species, setSpecies] = useState<SpeciesId>('human');
  const [configs, setConfigs] = useState<Record<SpeciesId, AppearanceConfig>>(loadSavedConfigs);
  const [animId, setAnimId] = useState<string>('idle');
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(false);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [mood, setMood] = useState<LightingMood>('studio');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [dockTab, setDockTab] = useState<DockTab>('look');
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [morphGroup, setMorphGroup] = useState<MorphGroupId>('face');
  const [lastNonHumanoid, setLastNonHumanoid] = useState<Exclude<SpeciesId, 'human'>>('dragon');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [glbError, setGlbError] = useState<string | null>(null);
  const [anatomyRecipe, setAnatomyRecipe] = useState<AnatomyRecipe>(
    () => editAnatomy({ reference: FEMALE_90_60_90_PARAMS }).state
  );
  const [humanAppearance, setHumanAppearance] = useState<HumanAppearance>(() => ({ ...DEFAULT_HUMAN_APPEARANCE }));
  const [anatomyQA, setAnatomyQA] = useState<AnatomyQAReport | null>(null);
  const [anatomyMetrics, setAnatomyMetrics] = useState<OuterBodyMetrics | null>(null);
  const [anatomyLoadingStage, setAnatomyLoadingStage] = useState<AnatomyComputeStage | null>(null);
  const [anatomyBuildError, setAnatomyBuildError] = useState<string | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const anatomyRefineTimer = useRef<number | null>(null);

  const activeConfig = configs[species];
  const meta = SPECIES_META[species];
  const isHumanoid = species === 'human';

  const stateRef = useRef({
    species,
    animId,
    playing,
    speed,
    showSkeleton,
    wireframe,
    mood,
    autoRotate,
    config: activeConfig,
    anatomyRecipe,
    humanAppearance,
  });
  stateRef.current = {
    species,
    animId,
    playing,
    speed,
    showSkeleton,
    wireframe,
    mood,
    autoRotate,
    config: activeConfig,
    anatomyRecipe,
    humanAppearance,
  };

  const engineRef = useRef<{
    rebuildSpecies: (sp: SpeciesId, cfg: AppearanceConfig) => void;
    updateAppearance: (cfg: AppearanceConfig) => void;
    updateLighting: (m: LightingMood) => void;
    glideCamera: (sp: SpeciesId, preset: CameraPreset) => void;
    setSkeletonVisible: (v: boolean) => void;
    setWireframe: (v: boolean) => void;
    setAutoRotate: (v: boolean) => void;
    capturePng: () => void;
    rebuildAnatomy: (recipe: AnatomyRecipe, appearance?: HumanAppearance, step?: number) => AnatomyQAReport;
    rebuildAnatomyAsync: (recipe: AnatomyRecipe, appearance?: HumanAppearance, step?: number) => void;
    applyAnatomyFace: (recipe: AnatomyRecipe) => void;
    updateHumanAppearance: (appearance: HumanAppearance) => void;
    exportAnatomy: (layer?: 'skin' | 'bone' | 'face') => ArrayBuffer;
  } | null>(null);

  // Initialize Three.js Studio Viewport once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL недоступен в этом браузере.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LIGHTING_MOODS.forge.bg);
    scene.fog = new THREE.FogExp2(LIGHTING_MOODS.forge.bg, 0.045);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.06,
      80
    );
    const initCam = getCameraCoords(stateRef.current.species, 'hero');
    camera.position.set(...initCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.45;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    const camGoalPos = new THREE.Vector3(...initCam.pos);
    const camGoalTarget = new THREE.Vector3(...initCam.target);
    let camGliding = false;
    controls.addEventListener('start', () => {
      camGliding = false;
    });

    // Dramatic 4-Light RPG Character Creator Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#8baad9', '#241815', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#ffdfbe', 2.8);
    keyLight.position.set(4.2, 6.5, 5.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    const d = 4.4;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.024;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#6ab4ff', 2.1);
    rimLight.position.set(-4.6, 3.8, -4.6);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#ff9652', 0.72);
    fillLight.position.set(-3.8, 1.6, 3.2);
    scene.add(fillLight);

    // Carved Basalt RPG Pedestal Plinth + Seamless Surrounding Floor
    const pedTex = createStonePedestalTextures(maxAniso);
    const pedGeo = new THREE.CylinderGeometry(2.65, 2.88, 0.16, 48);
    const pedMat = new THREE.MeshStandardMaterial({
      map: pedTex.map,
      normalMap: pedTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.62,
      metalness: 0.22,
    });
    const pedestal = new THREE.Mesh(pedGeo, pedMat);
    pedestal.position.y = -0.08; // Top surface flush at y = 0!
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    // Forged bronze inlay trim ring around pedestal edge
    const trimGeo = new THREE.TorusGeometry(2.65, 0.022, 10, 64);
    trimGeo.rotateX(Math.PI / 2);
    const trimMat = new THREE.MeshStandardMaterial({ color: '#9c7d48', roughness: 0.34, metalness: 0.88 });
    const trimRing = new THREE.Mesh(trimGeo, trimMat);
    trimRing.position.y = -0.005;
    scene.add(trimRing);

    const floorGeo = new THREE.CircleGeometry(22, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({ color: '#0d1016', roughness: 0.88, metalness: 0.08 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.16;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.003;
    scene.add(shadowPlane);

    let currentRig: RigInstance | null = null;
    let simTime = 0;

    const anatomyObj = new SkinnedAnatomyHuman();
    anatomyObj.group.visible = false;
    scene.add(anatomyObj.group);
    let anatomyBuilt = false;

    let source:ReturnType<typeof cleanMesh>|undefined;
    let model:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>|undefined;
    let record:MeshState|null=null;
    let fitBody:ReturnType<typeof bindBody>|undefined;
    let fitted:ReturnType<ReturnType<typeof bindBody>>|undefined;
    let cycle:ReturnType<typeof motionClip>|undefined;
    let helper:THREE.SkeletonHelper|undefined;
    let clock=0;
    let meshTextures:THREE.Texture[]=[];
    let meshTexUrls:string[]=[];
    let baseColorTex:THREE.Texture|null=null;
    let baseVertexColors=true;
    let lastVertexStretch:Float32Array|null=null;

    function disposeMeshTextures(){
      for(const tex of meshTextures)tex.dispose();
      for(const url of meshTexUrls)URL.revokeObjectURL(url);
      meshTextures=[];meshTexUrls=[];baseColorTex=null;
    }
    function loadEmbeddedTexture(img:{bytes:Uint8Array,mimeType:string},srgb:boolean){
      const url=URL.createObjectURL(new Blob([new Uint8Array(img.bytes)],{type:img.mimeType}));
      meshTexUrls.push(url);
      const tex=new THREE.TextureLoader().load(url);
      tex.flipY=false;
      tex.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
      tex.anisotropy=maxAniso;
      meshTextures.push(tex);
      return tex;
    }
    function bindOpts(rec:MeshState){
      return {equipment:rec.equipment,jointOffsets:rec.jointOffsets,rigidAttach:rec.rigidAttach};
    }
    function removeBones(){
      if(helper){scene.remove(helper);helper.dispose();helper=undefined}
      if(model instanceof THREE.SkinnedMesh){
        model.skeleton.dispose();
        model.clear();
      }
      fitted=undefined;cycle=undefined;
    }
    function poseMesh(){
      if(!cycle||!(model instanceof THREE.SkinnedMesh))return;
      const f=clock%cycle.period/cycle.period*(cycle.times.length-1);
      const n=Math.floor(f);
      for(const {id,data,width} of cycle.channels){
        const bone=model.skeleton.bones[id],i=n*width;
        if(width===3)bone.position.set(
          THREE.MathUtils.lerp(data[i],data[i+3],f-n),
          THREE.MathUtils.lerp(data[i+1],data[i+4],f-n),
          THREE.MathUtils.lerp(data[i+2],data[i+5],f-n));
        else {
          THREE.Quaternion.slerpFlat(blendQ,0,data,i,data,i+4,f-n);
          bone.quaternion.fromArray(blendQ);
        }
      }
    }
    const blendQ:number[]=[0,0,0,1];
    function preview(next:MeshState){
      if(!model||!source)throw Error('Load a mesh first');
      const active=next.mode!=='static';
      if(active&&!fitBody)fitBody=bindBody(source,bindOpts(next));
      const rig=active?fitBody!():undefined;
      const walk=rig&&allMotions.includes(next.mode)?motionClip(rig,next.mode,next):undefined;
      const geometry=model.geometry;
      if(!rig&&!fitted)return;
      if(!rig||!fitted){
        removeBones();
        const obj=rig?new THREE.SkinnedMesh(geometry,model.material):new THREE.Mesh(geometry,model.material);
        obj.position.copy(model.position);obj.scale.copy(model.scale);
        obj.castShadow=obj.receiveShadow=true;
        scene.remove(model);scene.add(obj);model=obj;
        if(!rig){geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');return}

        const bones:THREE.Bone[]=rig.names.map((name:string)=>{const b=new THREE.Bone();b.name=name;return b});
        bones.forEach((b,i)=>(i?bones[rig.parents[i]]:obj).add(b));
        if(obj instanceof THREE.SkinnedMesh){
          obj.bind(new THREE.Skeleton(bones),new THREE.Matrix4());
          obj.frustumCulled=false;
        }
        helper=new THREE.SkeletonHelper(obj);
        helper.visible=stateRef.current.showSkeleton;
        scene.add(helper);
      }
      if(!rig)return;
      if(rig.ji!==fitted?.ji){
        geometry.setAttribute('skinIndex',new THREE.BufferAttribute(rig.ji,4));
        geometry.setAttribute('skinWeight',new THREE.BufferAttribute(rig.ws,4));
      }
      next.equipmentParts=rig.equipment.parts;
      if(model instanceof THREE.SkinnedMesh){
        const skeleton=model.skeleton;
        skeleton.bones.forEach((b,i)=>{
          b.position.fromArray(rig.local[i]);b.quaternion.identity();
          const p=rig.points[i];
          skeleton.boneInverses[i].makeTranslation(-p[0],-p[1],-p[2]);
        });
      }
      fitted=rig;cycle=walk;poseMesh();
    }
    function setMeshColorOverride(colors:Uint16Array|null){
      if(!source||!model)return;
      const attr=model.geometry.getAttribute('color') as THREE.BufferAttribute;
      const mat=model.material;
      if(colors===null){
        attr.array=source.colors;
        attr.needsUpdate=true;
        if(mat.map!==baseColorTex||mat.vertexColors!==baseVertexColors){
          mat.map=baseColorTex;
          mat.vertexColors=baseVertexColors;
          mat.needsUpdate=true;
        }
      }else{
        attr.array=colors;
        attr.needsUpdate=true;
        if(mat.map!==null||!mat.vertexColors){
          mat.map=null;
          mat.vertexColors=true;
          mat.needsUpdate=true;
        }
      }
    }
    function buildStretchColors(stretch:Float32Array){
      const n=stretch.length, colors=new Uint16Array(n*4);
      for(let i=0;i<n;i++){
        const t=Math.max(0,Math.min(1,stretch[i]/.32));
        // Cool teal (0%) -> bright amber (16%) -> hot crimson (32%+)
        const r=t<.5?Math.round((.12+1.76*t)*65535):65535;
        const g=t<.5?Math.round((.55+.70*t)*65535):Math.round((.90-1.64*(t-.5))*65535);
        const b=t<.5?Math.round((.72-1.24*t)*65535):Math.round((.10-.14*(t-.5))*65535);
        colors[4*i]=Math.max(0,Math.min(65535,r));
        colors[4*i+1]=Math.max(0,Math.min(65535,g));
        colors[4*i+2]=Math.max(0,Math.min(65535,b));
        colors[4*i+3]=65535;
      }
      return colors;
    }
    function buildEquipmentAllColors(rig:ReturnType<ReturnType<typeof bindBody>>){
      if(!source)return new Uint16Array(0);
      const colors=source.colors.slice(), labels=rig.equipment.labels;
      const palette=[[65535,24000,6000],[8000,56000,52000],[58000,52000,8000],[52000,18000,62000],[18000,60000,26000]];
      for(let i=0;i<labels.length;i++)if(labels[i]>0){
        const c=palette[(labels[i]-1)%palette.length];
        colors[4*i]=c[0];colors[4*i+1]=c[1];colors[4*i+2]=c[2];
      }
      return colors;
    }
    function paintEquipment(id:string|null,rig?:ReturnType<ReturnType<typeof bindBody>>){
      if(!source||!model)throw Error('Load a mesh first');
      if(id===null){
        setMeshColorOverride(null);
        return;
      }
      const gear=rig?.equipment,part=(gear?.parts.findIndex(p=>p.id===id)??-1)+1;
      if(!part||!gear)throw Error('Unknown equipment patch: '+id);
      const colors=source.colors.slice();
      for(let i=0;i<gear.labels.length;i++)if(gear.labels[i]===part){
        colors[4*i]=65535;colors[4*i+1]=18000;colors[4*i+2]=2000;
      }
      setMeshColorOverride(colors);
    }
    function paintOverlay(rec:MeshState,rig?:ReturnType<ReturnType<typeof bindBody>>){
      if(!source||!model)return;
      if(rec.heatmap&&lastVertexStretch){
        setMeshColorOverride(buildStretchColors(lastVertexStretch));
      }else if(rec.highlighted!==null){
        paintEquipment(rec.highlighted,rig??fitted);
      }else{
        setMeshColorOverride(null);
      }
    }
    function runAuditInternal(rec:MeshState,opts:{modes?:string[],profile?:string}={}){
      if(!source)throw Error('Load a mesh first');
      fitBody??=bindBody(source,bindOpts(rec));
      const rig=fitBody();
      const raw=auditRig(source,rig,{profile:opts.profile??rec.profile,modes:opts.modes,includeVertexStretch:true});
      lastVertexStretch=raw.vertexStretch??null;
      const {vertexStretch:_,...report}=raw;
      return {report:report as AuditReport,rig};
    }
    function clearMesh() {
      if(!model) return;
      removeBones();fitBody=undefined;clock=0;lastVertexStretch=null;
      disposeMeshTextures();
      scene.remove(model);
      model.geometry.dispose();
      model.material.dispose();
      model=undefined;source=undefined;record=null;
      const isHumanNow = stateRef.current.species === 'human';
      if(currentRig){
        currentRig.group.visible=!isHumanNow;
        currentRig.skeletonHelper.visible=!isHumanNow && stateRef.current.showSkeleton;
      }
      anatomyObj.group.visible=isHumanNow;
      setMeshState(null);
    }
    const meshAPI:MeshAPI={
      read:()=>structuredClone(record),
      close:clearMesh,
      load(buffer,name='mesh.glb'){
        const next=cleanMesh(buffer.slice(0));
        const {min,max,vertices,triangles}=next.info;
        const g=new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.BufferAttribute(next.positions,3));
        g.setAttribute('normal',new THREE.BufferAttribute(next.directions,3));
        g.setAttribute('color',new THREE.BufferAttribute(next.colors,4,true));
        if(next.uv)g.setAttribute('uv',new THREE.BufferAttribute(next.uv,2));
        g.setIndex(new THREE.BufferAttribute(next.index,1));

        clearMesh();
        const tex=next.textures;
        baseColorTex=tex?.baseColor?loadEmbeddedTexture(tex.baseColor,true):null;
        const normalTex=tex?.normal?loadEmbeddedTexture(tex.normal,false):null;
        const mrTex=tex?.metallicRoughness?loadEmbeddedTexture(tex.metallicRoughness,false):null;
        baseVertexColors=next.hasVertexColors||!baseColorTex;
        const mat=new THREE.MeshStandardMaterial({
          map:baseColorTex,
          normalMap:normalTex,
          roughnessMap:mrTex,
          metalnessMap:mrTex,
          vertexColors:baseVertexColors,
          roughness:tex?.roughnessFactor??(mrTex?1:.77),
          metalness:tex?.metallicFactor??(mrTex?1:0),
          side:THREE.DoubleSide,
          wireframe:stateRef.current.wireframe,
        });
        if(tex?.baseColorFactor&&tex.baseColorFactor.length>=3){
          mat.color.setRGB(tex.baseColorFactor[0],tex.baseColorFactor[1],tex.baseColorFactor[2]);
        }
        const obj=new THREE.Mesh(g,mat);
        const factor=1.8/Math.max(...max.map((x,k)=>x-min[k]));
        obj.scale.setScalar(factor);
        obj.position.set(-(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2).multiplyScalar(factor);
        obj.castShadow=obj.receiveShadow=true;
        source=next;model=obj;scene.add(obj);
        if(currentRig){currentRig.group.visible=false;currentRig.skeletonHelper.visible=false}
        anatomyObj.group.visible=false;
        const q=next.info.quality;
        const warning=q.open||q.nonManifold||q.parts>1?
          `Частей: ${q.parts} · открытых рёбер: ${q.open} · рёбер с >2 гранями: ${q.nonManifold}`:'';
        record={
          name,vertices,triangles,edit:{},warning,
          equipment:true,highlighted:null,
          mode:'static',profile:'neutral',stride:.52,seconds:1.12,hipSwing:1,bow:0,
          bones:'nanorig',hasTextures:next.info.hasTextures,audit:null,heatmap:false,
        };
        setMeshState(record);setDockOpen(true);setDockTab('look');
        const distance=1.24/(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect));
        camGoalTarget.set(0, .96, 0);camGoalPos.set(0, 1.05, distance);
        camGliding=true;setCameraPreset('hero');
        return structuredClone(record);
      },
      apply(edit){
        if(!record||!model||!source) throw Error('Load a mesh first');
        source.apply(edit);
        const g=model.geometry;
        g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true;
        g.computeBoundingSphere();
        lastVertexStretch=null;
        preview(record);
        record={...record,edit:source.read(),audit:null};
        if(record.heatmap){
          const {report,rig}=runAuditInternal(record);
          record={...record,audit:report};
          paintOverlay(record,rig);
        }
        setMeshState(record);
        return structuredClone(record);
      },
      patch(delta){return meshAPI.apply({...record?.edit,...delta})},
      motion(mode,settings={}){
        if(!record||!['static','rig',...allMotions].includes(mode))throw Error('Unknown motion or missing mesh');
        const profile=settings.profile??record.profile;
        if(!builds.includes(profile))throw Error('Unknown profile');
        const reset=record.mode!==mode||profile!==record.profile;
        const preset=reset?defaults(allMotions.includes(mode)?mode:'walk'):record;
        const {stride=preset.stride,seconds=preset.seconds,hipSwing=reset?1:record.hipSwing,
          bow=reset?(profile==='dwarf' ? .78 : mode==='swagger' ? .32 : 0):record.bow}=settings;
        const next={...record,mode,profile,stride,seconds,hipSwing,bow};
        preview(next);
        if(reset){clock=0;if(cycle){poseMesh();setPlaying(true)}}
        record=next;setMeshState(next);
        return structuredClone(next);
      },
      equipment(settings){
        if(!record||!source)throw Error('Load a mesh first');
        const equipment=settings===undefined?record.equipment:structuredClone(settings);
        const nextBase={...record,equipment};
        const fit=settings===undefined&&fitBody?fitBody:bindBody(source,bindOpts(nextBase));
        const rig=fit(),parts=rig.equipment.parts;
        const highlighted=parts.some(p=>p.id===record!.highlighted)?record.highlighted:null;
        const next:MeshState={...nextBase,equipmentParts:parts,highlighted,audit:null};
        fitBody=fit;lastVertexStretch=null;
        preview(next);
        if(next.heatmap){
          const {report}=runAuditInternal(next);
          next.audit=report;
        }
        paintOverlay(next,rig);
        record=next;setMeshState(next);
        return structuredClone(next);
      },
      highlight(id){
        if(!record||!source)throw Error('Load a mesh first');
        const rig=id===null?undefined:(fitBody??=bindBody(source,bindOpts(record)))();
        const next={...record,highlighted:id,heatmap:id!==null?false:record.heatmap,equipmentParts:rig?.equipment.parts??record.equipmentParts};
        paintOverlay(next,rig);
        record=next;
        setMeshState(next);
        return structuredClone(next);
      },
      rigConfig(config){
        if(!record||!source)throw Error('Load a mesh first');
        const bones:BoneStandard=config.bones??record.bones;
        if(!boneStandards.includes(bones))throw Error('Unknown bone standard: '+bones);
        const rebind=config.jointOffsets!==undefined||config.rigidAttach!==undefined;
        const next:MeshState={
          ...record,
          bones,
          jointOffsets:config.jointOffsets!==undefined?structuredClone(config.jointOffsets):record.jointOffsets,
          rigidAttach:config.rigidAttach!==undefined?structuredClone(config.rigidAttach):record.rigidAttach,
          audit:rebind?null:record.audit,
        };
        if(rebind){
          const fit=bindBody(source,bindOpts(next));
          fitBody=fit;
          lastVertexStretch=null;
          preview(next);
          if(next.heatmap){
            const {report,rig}=runAuditInternal(next);
            next.audit=report;
            paintOverlay(next,rig);
          }
        }
        record=next;setMeshState(next);
        return structuredClone(next);
      },
      audit(opts={}){
        if(!record||!source)throw Error('Load a mesh first');
        const {report,rig}=runAuditInternal(record,opts);
        const next={...record,audit:report,equipmentParts:rig.equipment.parts};
        if(next.heatmap)paintOverlay(next,rig);
        record=next;setMeshState(next);
        return structuredClone(report);
      },
      heatmap(on){
        if(!record||!source)throw Error('Load a mesh first');
        const enabled=on===undefined?!record.heatmap:Boolean(on);
        let next:MeshState={...record,heatmap:enabled,highlighted:enabled?null:record.highlighted};
        let rig=fitted;
        if(enabled&&!lastVertexStretch){
          const res=runAuditInternal(next);
          next={...next,audit:res.report,equipmentParts:res.rig.equipment.parts};
          rig=res.rig;
        }
        paintOverlay(next,rig);
        record=next;setMeshState(next);
        return structuredClone(next);
      },
      sheet(mode='walk',opts={}){
        if(!record||!source||!model)throw Error('Load a mesh first');
        const animMode:Mode=allMotions.includes(mode)?mode:'walk';
        const overlay=opts.overlay??'none';
        const profile=opts.profile??record.profile;
        if(!builds.includes(profile))throw Error('Unknown profile: '+profile);
        const W=Math.max(512,Math.min(2048,Math.round(opts.width??1280)));
        const H=Math.max(256,Math.min(1024,Math.round(opts.height??640)));
        const tileW=Math.floor(W/4), tileH=Math.floor(H/2);

        // Save full live viewport state so the user sees zero disruption
        const savedRecord=record;
        const savedClock=clock;
        const savedCycle=cycle;
        const savedHelperVis=helper?.visible??stateRef.current.showSkeleton;
        const savedCamPos=camera.position.clone();
        const savedTarget=controls.target.clone();
        const savedAspect=camera.aspect;
        const savedSize=renderer.getSize(new THREE.Vector2());
        const savedPixelRatio=renderer.getPixelRatio();
        const savedFloor=floorMesh.visible, savedShadow=shadowPlane.visible, savedPed=pedestal.visible, savedTrim=trimRing.visible;
        const savedGliding=camGliding;

        const outCanvas=document.createElement('canvas');
        outCanvas.width=W; outCanvas.height=H;
        const ctx=outCanvas.getContext('2d')!;
        ctx.fillStyle='#0b101b';
        ctx.fillRect(0,0,W,H);

        try{
          fitBody??=bindBody(source,bindOpts(record));
          const tempState:MeshState={...record,mode:animMode,profile};
          preview(tempState);
          const rig=fitted!;
          const sheetClip=motionClip(rig,animMode,{profile,stride:record.stride,seconds:record.seconds,hipSwing:record.hipSwing,bow:record.bow});

          if(overlay==='stretch'){
            if(!lastVertexStretch)runAuditInternal(record,{profile});
            if(lastVertexStretch)setMeshColorOverride(buildStretchColors(lastVertexStretch));
          }else if(overlay==='equipment'){
            setMeshColorOverride(buildEquipmentAllColors(rig));
          }else{
            setMeshColorOverride(null);
          }
          if(helper)helper.visible=overlay==='skeleton';
          floorMesh.visible=false; shadowPlane.visible=false; pedestal.visible=false; trimRing.visible=false;

          renderer.setPixelRatio(1);
          renderer.setSize(tileW,tileH,false);
          camera.aspect=tileW/tileH;
          camera.updateProjectionMatrix();
          const dist=1.18/Math.tan(camera.fov*Math.PI/360);
          const centerY=0.92;

          const drawTile=(col:number,row:number,yawDeg:number,label:string)=>{
            const rad=yawDeg*Math.PI/180;
            camera.position.set(Math.sin(rad)*dist,centerY+0.06,Math.cos(rad)*dist);
            camera.lookAt(0,centerY,0);
            renderer.render(scene,camera);
            ctx.drawImage(renderer.domElement,col*tileW,row*tileH,tileW,tileH);
            ctx.strokeStyle='rgba(255,255,255,0.12)';
            ctx.strokeRect(col*tileW+0.5,row*tileH+0.5,tileW-1,tileH-1);
            ctx.fillStyle='rgba(8,12,22,0.72)';
            ctx.fillRect(col*tileW+8,row*tileH+8,Math.min(tileW-16,label.length*7+16),20);
            ctx.fillStyle='#e2e8f0';
            ctx.font='600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillText(label,col*tileW+14,row*tileH+22);
          };

          // Row 0: Bind-pose turnaround (Front, Side, Back, 3/4)
          if(model instanceof THREE.SkinnedMesh){
            model.skeleton.bones.forEach((b,i)=>{b.position.fromArray(rig.local[i]);b.quaternion.identity();});
          }
          drawTile(0,0,0,'FRONT 0°');
          drawTile(1,0,90,'SIDE 90°');
          drawTile(2,0,180,'BACK 180°');
          drawTile(3,0,38,'3/4 VIEW');

          // Row 1: 4 animation phases at 3/4 angle
          cycle=sheetClip;
          const phases=[0,0.25,0.5,0.75];
          phases.forEach((p,idx)=>{
            clock=p*sheetClip.period;
            poseMesh();
            drawTile(idx,1,38,`${animMode.toUpperCase()} ${Math.round(p*100)}%`);
          });

          // Subtle bottom footer bar with diagnostics if present
          const tag=`${record.name} · ${record.vertices}v · ${record.bones}${overlay!=='none'?' · '+overlay:''}${record.audit?` · stretch ${(record.audit.maxEdgeStretch*100).toFixed(1)}%`:''}`;
          ctx.fillStyle='rgba(8,12,22,0.78)';
          ctx.fillRect(0,H-22,W,22);
          ctx.fillStyle='#94a3b8';
          ctx.font='500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText(tag,10,H-7);
        }finally{
          floorMesh.visible=savedFloor; shadowPlane.visible=savedShadow; pedestal.visible=savedPed; trimRing.visible=savedTrim;
          renderer.setPixelRatio(savedPixelRatio);
          renderer.setSize(savedSize.x,savedSize.y,false);
          camera.aspect=savedAspect;
          camera.updateProjectionMatrix();
          camera.position.copy(savedCamPos);
          controls.target.copy(savedTarget);
          controls.update();
          camGliding=savedGliding;

          record=savedRecord;
          preview(savedRecord);
          cycle=savedCycle;
          clock=savedClock;
          if(cycle)poseMesh();
          if(helper)helper.visible=savedHelperVis;
          paintOverlay(savedRecord,fitted);
          renderer.render(scene,camera);
        }
        return outCanvas.toDataURL('image/png');
      },
      library(profile=record?.profile,opts={}){
        if(!source||!profile||!record)throw Error('Load a mesh first');
        fitBody??=bindBody(source,bindOpts(record));
        const rig=fitBody();
        const bones=opts.bones??record.bones;
        return rigGLB(source,rig,library(rig,profile,{includeExtra:opts.includeExtra}),{bones});
      },
      exportGLB(bones){
        if(!source||!record) throw Error('Load a mesh first');
        return fitted?rigGLB(source,fitted,cycle,{bones:bones??record.bones}):source.exportGLB();
      }
    };

    let anatomyWorker: Worker | null = null;
    let anatomyReqId = 0;
    let anatomyWorkerBusy = false;
    let queuedAnatomyReq: {
      recipe: AnatomyRecipe;
      appearance: HumanAppearance;
      step: number;
    } | null = null;

    const terminateAnatomyWorker = () => {
      queuedAnatomyReq = null;
      if (anatomyWorker) {
        anatomyWorker.terminate();
        anatomyWorker = null;
      }
      anatomyWorkerBusy = false;
    };

    const rebuildAnatomyInternal = (
      recipe: AnatomyRecipe,
      appearance: HumanAppearance = stateRef.current.humanAppearance,
      step = 2.5
    ): AnatomyQAReport => {
      terminateAnatomyWorker();
      anatomyReqId += 1;
      setAnatomyLoadingStage(null);
      setAnatomyBuildError(null);
      const res = anatomyObj.rebuild(recipe, appearance, {
        step,
        wireframe: stateRef.current.wireframe,
        showSkeleton: stateRef.current.showSkeleton,
      });
      anatomyBuilt = true;
      setAnatomyQA(res.qa);
      setAnatomyMetrics(res.metrics);
      anatomyObj.update(simTime, stateRef.current.animId);
      return res.qa;
    };

    const rebuildAnatomyAsync = (
      recipe: AnatomyRecipe,
      appearance: HumanAppearance = stateRef.current.humanAppearance,
      step = 2.5
    ) => {
      if (anatomyWorker && anatomyWorkerBusy) {
        if (anatomyBuilt) {
          // Keep the warm worker alive so cached skeleton/tissue/body stages survive rapid edits.
          queuedAnatomyReq = { recipe, appearance, step };
          return;
        }
        terminateAnatomyWorker();
      }
      anatomyReqId += 1;
      const reqId = anatomyReqId;
      if (!anatomyWorker) {
        anatomyWorker = new Worker(new URL('./anatomyWorker.ts', import.meta.url), {
          type: 'module',
        });
        anatomyWorker.onmessage = (event: MessageEvent<AnatomyWorkerResponse>) => {
          if (disposed) return;
          const msg = event.data;
          if (msg.id !== anatomyReqId) return;
          if (msg.type === 'stage') {
            setAnatomyLoadingStage(msg.stage);
            return;
          }
          anatomyWorkerBusy = false;
          setAnatomyLoadingStage(null);
          if (msg.type === 'error') {
            setAnatomyBuildError(msg.message);
          } else {
            const res = anatomyObj.applyComputedPayload(msg.payload, stateRef.current.humanAppearance, {
              wireframe: stateRef.current.wireframe,
              showSkeleton: stateRef.current.showSkeleton,
            });
            anatomyBuilt = true;
            if (
              msg.payload.rig.recipe &&
              sameAnatomy(msg.payload.rig.recipe, stateRef.current.anatomyRecipe)
            ) {
              anatomyObj.applyFace(stateRef.current.anatomyRecipe);
            }
            setAnatomyBuildError(null);
            setAnatomyQA(res.qa);
            setAnatomyMetrics(res.metrics);
            anatomyObj.update(simTime, stateRef.current.animId);
          }
          if (queuedAnatomyReq) {
            const next = queuedAnatomyReq;
            queuedAnatomyReq = null;
            rebuildAnatomyAsync(next.recipe, next.appearance, next.step);
          }
        };
        anatomyWorker.onerror = (err) => {
          if (disposed) return;
          anatomyWorkerBusy = false;
          queuedAnatomyReq = null;
          setAnatomyLoadingStage(null);
          setAnatomyBuildError(err.message || 'Ошибка фонового расчёта анатомии');
        };
      }
      anatomyWorkerBusy = true;
      setAnatomyBuildError(null);
      setAnatomyLoadingStage('skeleton');
      const req: AnatomyWorkerRequest = {
        id: reqId,
        recipe,
        skinColor: appearance.skinColor,
        headStep: step,
        bodyStep: 5,
      };
      anatomyWorker.postMessage(req);
    };

    const rebuildSpecies = (sp: SpeciesId, cfg: AppearanceConfig) => {
      clearMesh();
      if (currentRig) {
        scene.remove(currentRig.group);
        scene.remove(currentRig.skeletonHelper);
        currentRig.dispose();
        currentRig = null;
      }
      if (sp === 'human') {
        renderer.toneMappingExposure = 1.06;
        scene.environmentIntensity = 0.65;
        keyLight.position.set(4.5, 5.2, 5.0);
        fillLight.position.set(-3.2, 2.0, 4.2);
        if (!anatomyBuilt && !anatomyWorkerBusy) {
          rebuildAnatomyAsync(stateRef.current.anatomyRecipe, stateRef.current.humanAppearance, 2.5);
        }
        anatomyObj.group.visible = true;
        anatomyObj.setSkeletonVisible(stateRef.current.showSkeleton);
        anatomyObj.setWireframe(stateRef.current.wireframe);
        shadowPlane.scale.set(0.92, 1, 0.92);
        pedestal.scale.set(0.62, 1, 0.62);
        trimRing.scale.set(0.62, 1, 0.62);
        anatomyObj.update(simTime, stateRef.current.animId);
        return;
      }

      anatomyObj.group.visible = false;
      renderer.toneMappingExposure = 1.16;
      scene.environmentIntensity = 1;
      keyLight.position.set(4.2, 6.5, 5.4);
      fillLight.position.set(-3.8, 1.6, 3.2);
      currentRig = createSpeciesRig(sp, cfg, maxAniso);
      currentRig.skeletonHelper.visible = stateRef.current.showSkeleton;
      currentRig.setWireframe(stateRef.current.wireframe);
      scene.add(currentRig.group);
      scene.add(currentRig.skeletonHelper);

      const sSize = SPECIES_META[sp].shadowSize * cfg.scale;
      shadowPlane.scale.set(sSize, 1, sSize);
      const pedScale = sp === 'dragon' ? 1.45 : sp === 'cat' ? 0.52 : 0.72;
      pedestal.scale.set(pedScale, 1, pedScale);
      trimRing.scale.set(pedScale, 1, pedScale);
      currentRig.update(simTime, 0.016, stateRef.current.animId, cfg);
    };

    const updateLighting = (m: LightingMood) => {
      const cfg = LIGHTING_MOODS[m];
      scene.background = new THREE.Color(cfg.bg);
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.set(cfg.bg);
      keyLight.color.set(cfg.key);
      keyLight.intensity = cfg.keyI;
      hemiLight.color.set(cfg.hemiSky);
      hemiLight.groundColor.set(cfg.hemiGround);
      rimLight.color.set(cfg.rim);
      rimLight.intensity = cfg.rimI;
      fillLight.color.set(cfg.fill);
      fillLight.intensity = cfg.fillI;
    };

    const glideCamera = (sp: SpeciesId, preset: CameraPreset) => {
      if (sp === 'human' && !model) {
        const latest = anatomyObj.getLatest();
        const headY = (latest?.rig.body.headOrigin[1] ?? 1657) * 0.001;
        const headZ = (latest?.rig.body.headOrigin[2] ?? 0) * 0.001;
        const stature = (latest?.rig.statureProxyMm ?? 1755) * 0.001;
        if (preset === 'face') {
          camGoalTarget.set(0, headY - 0.02, headZ+0.01);
          camGoalPos.set(0.08, headY + 0.01, headZ+0.56);
        } else if (preset === 'torso') {
          camGoalTarget.set(0, stature * 0.68, 0);
          camGoalPos.set(0.45, stature * 0.72, 1.38);
        } else if (preset === 'profile') {
          camGoalTarget.set(0, stature * 0.55, 0);
          camGoalPos.set(2.45, stature * 0.58, 0.02);
        } else {
          camGoalTarget.set(0, stature * 0.52, 0);
          camGoalPos.set(0.26, stature * 0.56, 2.72);
        }
        camGliding = true;
        return;
      }
      if (model) {
        const dist = 1.24 / (Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect));
        if (preset === 'face' && source) {
          const { min, max, face } = source.info;
          const hBase = (max[1] - min[1]) * model.scale.y;
          const hScale = 1 + 0.24 * (record?.edit?.height ?? 0);
          const faceY = face.noseY * hBase * hScale;
          const faceZ = face.faceZ * hBase;
          const headWorld = Math.max(0.16, face.headH * hBase * hScale);
          const faceDist = Math.max(0.48, headWorld * 2.75);
          camGoalTarget.set(0, faceY, faceZ * 0.45);
          camGoalPos.set(0, faceY + headWorld * 0.06, faceZ + faceDist);
        } else if (preset === 'face') {
          camGoalTarget.set(0, 1.58, 0);
          camGoalPos.set(0, 1.62, 0.72);
        } else if (preset === 'torso') {
          camGoalTarget.set(0, 1.24, 0);
          camGoalPos.set(0.85, 1.32, 1.42);
        } else if (preset === 'profile') {
          camGoalTarget.set(0, 0.94, 0);
          camGoalPos.set(dist, 1.02, 0);
        } else {
          camGoalTarget.set(0, 0.96, 0);
          camGoalPos.set(0, 1.05, dist);
        }
        camGliding = true;
        return;
      }
      const { pos, target } = getCameraCoords(sp, preset);
      camGoalPos.set(...pos);
      camGoalTarget.set(...target);
      camGliding = true;
    };

    rebuildSpecies(stateRef.current.species, stateRef.current.config);
    updateLighting(stateRef.current.mood);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    engineRef.current = {
      rebuildSpecies,
      updateAppearance: (cfg) => {
        if (!currentRig) return;
        currentRig.applyAppearance(cfg, maxAniso);
        const sSize = SPECIES_META[stateRef.current.species].shadowSize * cfg.scale;
        shadowPlane.scale.set(sSize, 1, sSize);
      },
      updateLighting,
      glideCamera,
      setSkeletonVisible: (v) => {
        if (helper) helper.visible = v;
        if (currentRig) currentRig.skeletonHelper.visible = !model && stateRef.current.species !== 'human' && v;
        anatomyObj.setSkeletonVisible(!model && stateRef.current.species === 'human' && v);
      },
      setWireframe: (v) => {
        if (model) model.material.wireframe = v;
        if (currentRig) currentRig.setWireframe(v);
        anatomyObj.setWireframe(v);
      },
      setAutoRotate: (v) => {
        controls.autoRotate = !isSoftwareGl && v;
        controls.autoRotateSpeed = 1.5;
      },
      capturePng: () => {
        renderer.render(scene, camera);
        const url = renderer.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `nanorig-${stateRef.current.species}-${Date.now()}.png`;
        link.href = url;
        link.click();
      },
      rebuildAnatomy: rebuildAnatomyInternal,
      rebuildAnatomyAsync,
      applyAnatomyFace: (recipe) => {
        if (anatomyBuilt) {
          anatomyObj.applyFace(recipe);
        }
      },
      updateHumanAppearance: (appearance) => {
        if (anatomyBuilt) {
          anatomyObj.updateAppearance(appearance);
        }
      },
      exportAnatomy: (layer = 'face') => {
        if (!anatomyBuilt) {
          rebuildAnatomyInternal(stateRef.current.anatomyRecipe, stateRef.current.humanAppearance, 2.5);
        }
        if (layer === 'face') return anatomyObj.exportFace();
        const latest = anatomyObj.getLatest();
        if (!latest) throw Error('Anatomy mesh not built');
        return exportAnatomyGLB(layer === 'bone' ? latest.bone : latest.skin);
      },
    };

    const human = () => {
      if(model) throw Error('Use nanoRig.mesh or close the imported mesh');
      if (!currentRig || stateRef.current.species !== 'human') throw Error('Use nanoRig.anatomy for the skeleton-driven humanoid');
      return currentRig;
    };
    const editAnatomyLive = (
      command: AnatomyCommand,
      opts?: { appearance?: Partial<HumanAppearance>; step?: number }
    ) => {
      if (model) clearMesh();
      const prev = stateRef.current.anatomyRecipe;
      const result = editAnatomy(
        command.state === undefined && command.reference === undefined && command.seed === undefined
          ? { state: prev, ...command }
          : command
      );
      const next = result.state;
      const nextApp: HumanAppearance = { ...stateRef.current.humanAppearance, ...(opts?.appearance ?? {}) };
      const appearanceChanged =
        nextApp.skinColor !== stateRef.current.humanAppearance.skinColor ||
        nextApp.eyeColor !== stateRef.current.humanAppearance.eyeColor;
      stateRef.current.anatomyRecipe = next;
      stateRef.current.humanAppearance = nextApp;
      setAnatomyRecipe(next);
      setHumanAppearance(nextApp);
      if (stateRef.current.species !== 'human') {
        stateRef.current.species = 'human';
        setSpecies('human');
        rebuildSpecies('human', stateRef.current.config);
      }
      if (anatomyBuilt && sameAnatomy(prev, next) && !opts?.step) {
        if (appearanceChanged) anatomyObj.updateAppearance(nextApp);
        anatomyObj.applyFace(next);
        return { ...result, qa: anatomyObj.getLatest()?.qa ?? null };
      }
      const qa = rebuildAnatomyInternal(next, nextApp, opts?.step ?? 2.5);
      return { ...result, qa };
    };
    window.nanoRig = {
      mesh:meshAPI,
      anatomy: {
        read: () => ({
          state: structuredClone(stateRef.current.anatomyRecipe),
          params: structuredClone(readRecipe(stateRef.current.anatomyRecipe).params),
          appearance: structuredClone(stateRef.current.humanAppearance),
          qa: anatomyObj.getLatest()?.qa ?? null,
          metrics: anatomyObj.getLatest()?.metrics ?? null,
          receipt: anatomyObj.getReceipt(),
        }),
        run: (request) => runAnatomy(request, inspectAnatomy, undefined, inspectFace),
        edit: editAnatomyLive,
        apply: (patch, opts) => {
          const cmd = commandForPatch(stateRef.current.anatomyRecipe, patch);
          const { qa } = editAnatomyLive(cmd, opts);
          glideCamera('human', 'hero');
          setCameraPreset('hero');
          return qa ?? rebuildAnatomyInternal(stateRef.current.anatomyRecipe, stateRef.current.humanAppearance, opts?.step ?? 2.5);
        },
        face: (weights = false) => {
          if (!anatomyBuilt) {
            rebuildAnatomyInternal(stateRef.current.anatomyRecipe, stateRef.current.humanAppearance, 2.5);
          }
          return anatomyObj.readFace(weights);
        },
        exportGLB: (layer = 'face') => engineRef.current!.exportAnatomy(layer),
      },
      read() {
        human();
        const cfg = stateRef.current.config;
        const keys = [...colors, ...Object.keys(ranges)] as (keyof AppearanceConfig)[];
        return structuredClone({ ...Object.fromEntries(keys.map(k => [k, cfg[k]])),
          spots: cfg.spots, faceMorphs: cfg.faceMorphs, portrait: cfg.portrait ?? null });
      },
      apply(input) {
        const rig = human();
        const cfg = humanLook(stateRef.current.config, input);
        engineRef.current!.updateAppearance(cfg);
        stateRef.current.config = cfg;
        setConfigs(prev => ({ ...prev, human: cfg }));
        setAnimId('idle');
        setPlaying(false);
        setAutoRotate(false);
        controls.autoRotate = false;
        simTime = 0;
        rig.update(0, 0, 'idle', cfg);
        glideCamera('human', 'face');
        setCameraPreset('face');
        return { ...rig.fitError };
      },
      view(yaw = 0, pitch = 0, roll = 0) {
        if (![pitch,roll].every(a => Number.isFinite(a) && Math.abs(a)<=180)) throw Error("Invalid rotation");
        if (!Number.isFinite(yaw) || Math.abs(yaw) > 180) throw Error('Expected yaw in degrees');
        const rig = human();
        const cfg = stateRef.current.config;
        rig.update(0, 0, 'idle', cfg);
        const head = rig.bones.head;
        const center = head.localToWorld(new THREE.Vector3(0, .06, .008));
        const h = .16 * cfg.scale / Math.min(1, camera.aspect);
        const w = h * camera.aspect;
        const ortho = new THREE.OrthographicCamera(-w, w, h, -h, .01, 5);
        head.getWorldQuaternion(ortho.quaternion);
        ortho.rotateY(yaw * Math.PI / 180);
        ortho.position.copy(center);
        ortho.rotateX(pitch*Math.PI/180);
        ortho.rotateZ(roll*Math.PI/180);
        ortho.translateZ(1);
        try {
          renderer.render(scene, ortho);
          return renderer.domElement.toDataURL('image/png');
        } finally {
          rig.update(simTime, 0, stateRef.current.animId, cfg);
          renderer.render(scene, camera);
        }
      },
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Контекст WebGL потерян — восстановление...');
    };
    const onContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      if (w < 1) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastNow = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      const st = stateRef.current;
      if (st.playing) simTime += rawDt * st.speed;
      if(cycle&&st.playing){clock+=rawDt*st.speed;poseMesh()}

      if (!model) {
        if (st.species === 'human') {
          anatomyObj.update(simTime, st.animId);
        } else if (currentRig) {
          currentRig.update(simTime, st.playing ? rawDt * st.speed : 0, st.animId, st.config);
          const sSize = SPECIES_META[st.species].shadowSize * st.config.scale;
          shadowPlane.scale.set(sSize, 1, sSize);
        }
      }

      if (camGliding) {
        const lambda = 6.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camGoalPos.x, lambda, rawDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camGoalPos.y, lambda, rawDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camGoalPos.z, lambda, rawDt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoalTarget.x, lambda, rawDt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoalTarget.y, lambda, rawDt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoalTarget.z, lambda, rawDt);
        if (
          camera.position.distanceToSquared(camGoalPos) < 0.0004 &&
          controls.target.distanceToSquared(camGoalTarget) < 0.0004
        ) {
          camGliding = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      if (anatomyRefineTimer.current !== null) {
        window.clearTimeout(anatomyRefineTimer.current);
        anatomyRefineTimer.current = null;
      }
      terminateAnatomyWorker();
      clearMesh();
      delete window.nanoRig;
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      currentRig?.dispose();
      envTex.dispose();
      pedTex.dispose();
      anatomyObj.dispose();
      scene.remove(anatomyObj.group);
      pedGeo.dispose();
      pedMat.dispose();
      trimGeo.dispose();
      trimMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      renderer.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') setDockOpen((o) => !o);
      else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSelectSpecies = (next: SpeciesId, overrideCfg?: AppearanceConfig) => {
    if (meshState) window.nanoRig?.mesh.close();
    if (next !== 'human') setLastNonHumanoid(next);
    const cfg = overrideCfg
      ? { ...overrideCfg, faceMorphs: { ...overrideCfg.faceMorphs } }
      : configs[next];
    if (overrideCfg) {
      setConfigs((prev) => ({ ...prev, [next]: cfg }));
    }
    if (next === species && !meshState) {
      if (overrideCfg) engineRef.current?.updateAppearance(cfg);
      return;
    }
    setSpecies(next);
    setAnimId('idle');
    setCameraPreset('hero');
    stateRef.current.species = next;
    stateRef.current.animId = 'idle';
    stateRef.current.config = cfg;
    engineRef.current?.rebuildSpecies(next, cfg);
    engineRef.current?.glideCamera(next, 'hero');
  };

  const handleSelectCategory = (cat: 'humanoid' | 'nonhumanoid') => {
    if (cat === 'humanoid') handleSelectSpecies('human');
    else handleSelectSpecies(lastNonHumanoid);
  };

  const handleAnatomyCommand = (cmd: AnatomyCommand) => {
    const prev = stateRef.current.anatomyRecipe;
    let res: ReturnType<typeof editAnatomy>;
    try {
      res = editAnatomy(
        cmd.state === undefined && cmd.reference === undefined && cmd.seed === undefined
          ? { state: prev, ...cmd }
          : cmd
      );
    } catch (err) {
      setAnatomyBuildError(err instanceof Error ? err.message : String(err));
      return;
    }
    const next = res.state;
    setAnatomyRecipe(next);
    stateRef.current.anatomyRecipe = next;
    setAnatomyBuildError(null);

    if (sameAnatomy(prev, next)) {
      // Face-only edits (pose, bone offsets, fit, weights, faceLinked) apply instantaneously in 0ms.
      engineRef.current?.applyAnatomyFace(next);
      return;
    }

    const prevSex = readRecipe(prev).params.sexProfile;
    const nextSex = readRecipe(next).params.sexProfile;
    if (anatomyRefineTimer.current !== null) {
      window.clearTimeout(anatomyRefineTimer.current);
      anatomyRefineTimer.current = null;
    }
    if (prevSex !== nextSex || cmd.reference !== undefined) {
      engineRef.current?.rebuildAnatomyAsync(next, stateRef.current.humanAppearance, 2.5);
      engineRef.current?.glideCamera('human', cameraPreset);
    } else {
      anatomyRefineTimer.current = window.setTimeout(() => {
        anatomyRefineTimer.current = null;
        engineRef.current?.rebuildAnatomyAsync(
          stateRef.current.anatomyRecipe,
          stateRef.current.humanAppearance,
          2.5
        );
      }, 300);
    }
  };

  const patchHumanAppearance = (patch: Partial<HumanAppearance>) => {
    const next: HumanAppearance = { ...humanAppearance, ...patch };
    setHumanAppearance(next);
    stateRef.current.humanAppearance = next;
    engineRef.current?.updateHumanAppearance(next);
  };

  const resetAnatomy = () => {
    if (anatomyRefineTimer.current !== null) {
      window.clearTimeout(anatomyRefineTimer.current);
      anatomyRefineTimer.current = null;
    }
    const sex = readRecipe(anatomyRecipe).params.sexProfile;
    const cmd = commandForReference(
      anatomyRecipe,
      sex === 'female' ? FEMALE_90_60_90_PARAMS : { sexProfile: 'male' }
    );
    const next = editAnatomy(cmd).state;
    delete next.face;
    setAnatomyRecipe(next);
    stateRef.current.anatomyRecipe = next;
    engineRef.current?.rebuildAnatomyAsync(next, stateRef.current.humanAppearance, 2.5);
  };

  const downloadAnatomyGLB = (layer: 'face' | 'skin' = 'face') => {
    if (!engineRef.current) return;
    const sex = readRecipe(anatomyRecipe).params.sexProfile;
    const buf = engineRef.current.exportAnatomy(layer);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([buf]));
    link.download = `nanorig-human-${sex}-${layer}.glb`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };

  const openAnatomyInMeshEditor = () => {
    if (!engineRef.current || !window.nanoRig) return;
    const sex = readRecipe(anatomyRecipe).params.sexProfile;
    const buf = engineRef.current.exportAnatomy('skin');
    window.nanoRig.mesh.load(buf, `human-${sex}.glb`);
  };

  const handleTabChange = (nextTab: DockTab) => {
    setDockTab(nextTab);
    if (nextTab === 'shape' && species === 'human') {
      setCameraPreset('face');
      engineRef.current?.glideCamera(species, 'face');
    } else if (cameraPreset === 'face' && nextTab !== 'shape') {
      setCameraPreset('hero');
      engineRef.current?.glideCamera(species, 'hero');
    }
  };

  const patchConfig = (patch: Partial<AppearanceConfig>) => {
    setConfigs((prev) => {
      const nextCfg = { ...prev[species], ...patch };
      engineRef.current?.updateAppearance(nextCfg);
      return { ...prev, [species]: nextCfg };
    });
  };

  const patchMorph = (key: keyof FaceMorphs, value: number) => {
    patchConfig({ faceMorphs: { ...activeConfig.faceMorphs, [key]: value } });
  };

  const resetFaceMorphs = () => {
    patchConfig({ faceMorphs: { ...DEFAULT_FACE_MORPHS } });
  };

  const applyPreset = (presetCfg: AppearanceConfig) => {
    const clone: AppearanceConfig = { ...presetCfg, faceMorphs: { ...presetCfg.faceMorphs } };
    setConfigs((prev) => ({ ...prev, [species]: clone }));
    engineRef.current?.updateAppearance(clone);
  };

  const randomizeConfig = () => {
    const randHex = () =>
      '#' +
      new THREE.Color()
        .setHSL(Math.random(), 0.3 + Math.random() * 0.45, 0.22 + Math.random() * 0.44)
        .getHexString();
    const pat = meta.patterns[Math.floor(Math.random() * meta.patterns.length)].id;
    const finishes: AppearanceConfig['finish'][] = ['matte', 'satin', 'metallic'];
    const markings: FaceMarking[] = ['none', 'scar', 'warpaint', 'runes'];
    const rf = () => Number(((Math.random() - 0.5) * 1.4).toFixed(2));
    const skinTone = FITZPATRICK_TONES[Math.floor(Math.random() * FITZPATRICK_TONES.length)].hex;
    const secCount = species === 'dog' ? 3 : meta.secondaryVariants.length;
    patchConfig({
      portrait: undefined,
      glasses: 0,
      spots: [],
      primaryColor: species === 'human' ? skinTone : randHex(),
      secondaryColor: randHex(),
      accentColor: randHex(),
      eyeColor: randHex(),
      eyeColorR: randHex(),
      heterochromia: Math.random() > 0.78,
      glowColor: randHex(),
      glowIntensity: Number((0.4 + Math.random() * 0.9).toFixed(2)),
      pattern: pat,
      faceMarking: species === 'human' && Math.random() > 0.5 ? 'none' : markings[Math.floor(Math.random() * markings.length)],
      finish: finishes[Math.floor(Math.random() * finishes.length)],
      styleVariant: Math.floor(Math.random() * meta.variants.length),
      secondaryVariant: Math.floor(Math.random() * secCount),
      gearVariant: Math.floor(Math.random() * meta.gears.length),
      scale: Number((0.92 + Math.random() * 0.16).toFixed(2)),
      build: Number((0.9 + Math.random() * 0.24).toFixed(2)),
      shoulderWidth: Number((0.92 + Math.random() * 0.22).toFixed(2)),
      featureScale: Number((0.88 + Math.random() * 0.28).toFixed(2)),
      blush: Number((0.18 + Math.random() * 0.45).toFixed(2)),
      freckles: Number((Math.random() * 0.45).toFixed(2)),
      stubble: Number((Math.random() * 0.65).toFixed(2)),
      faceMorphs: {
        ...DEFAULT_FACE_MORPHS,
        faceWidth: Number((rf() * 0.65).toFixed(2)),
        jawWidth: rf(),
        cheekbones: rf(),
        browRidge: rf(),
        eyeSlant: rf(),
        eyeSize: Number((rf() * 0.65).toFixed(2)),
        noseSize: Number((rf() * 0.75).toFixed(2)),
        noseWidth: rf(),
        noseBridge: rf(),
        lipWidth: Number((rf() * 0.75).toFixed(2)),
        lipFullness: rf(),
        chinLength: Number((rf() * 0.75).toFixed(2)),
      },
    });
  };

  const saveAllToStorage = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(configs));
      setSavedNotice('Сохранено');
      window.setTimeout(() => setSavedNotice(null), 1800);
    } catch {
      setSavedNotice('Ошибка');
    }
  };

  // Strict wiring checks: only render controls that genuinely affect the current 3D rig
  const showGlowColor =
    species === 'dragon' ||
    (species === 'human' && (activeConfig.faceMarking === 'runes' || activeConfig.gearVariant === 3)) ||
    (species === 'cat' && activeConfig.gearVariant === 1);
  const showGlowIntensity = species === 'dragon' || (species === 'human' && activeConfig.gearVariant === 3);
  const showPattern =
    species === 'human'
      ? activeConfig.gearVariant !== 2 && activeConfig.gearVariant < 4
      : species === 'dragon'
        ? activeConfig.gearVariant !== 3
        : true;
  const secondaryOptions = species === 'dog' ? meta.secondaryVariants.slice(0, 3) : meta.secondaryVariants;

  const morphLabelByKey = new Map(meta.morphLabels.map((m) => [m.key, m.label]));
  const activeMorphGroup = HUMAN_MORPH_GROUPS.find((g) => g.id === morphGroup) ?? HUMAN_MORPH_GROUPS[0];

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-[#0b0e14] text-slate-100 select-none">
      <input
        ref={glbInputRef}
        hidden
        type="file"
        accept=".glb"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            setGlbError(null);
            void f.arrayBuffer().then((buf) => {
              try {
                window.nanoRig?.mesh.load(buf, f.name);
              } catch (err) {
                setGlbError(String(err));
                setDockOpen(true);
              }
            });
          }
        }}
      />

      {/* Compact Single-Row Top Bar (never covers the 3D viewport) */}
      <header className="h-12 shrink-0 border-b border-white/8 bg-[#10141c] px-4 flex items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-4 min-w-0">
          <span className="text-sm font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
            NanoRig 3D
          </span>

          {/* Clean 2-Category Preset Switch: Humanoid (skeleton-driven skin) vs Non-Humanoid */}
          <nav
            aria-label="Тип модели"
            className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => handleSelectCategory('humanoid')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                !meshState && isHumanoid
                  ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Гуманоид
            </button>
            <button
              type="button"
              onClick={() => handleSelectCategory('nonhumanoid')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                !meshState && !isHumanoid
                  ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Негуманоид
            </button>
          </nav>

          <button
            type="button"
            onClick={() => glbInputRef.current?.click()}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              meshState
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-white/6 text-slate-200 hover:bg-white/12 border border-transparent'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{meshState ? 'GLB активен' : 'Открыть GLB'}</span>
          </button>
        </div>

        {/* Right: Real Viewport Controls Only */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden md:flex items-center gap-0.5 rounded-lg bg-white/5 p-0.5 mr-1">
            {(
              [
                { id: 'hero', label: 'Общий' },
                { id: 'face', label: 'Лицо' },
                { id: 'torso', label: 'Торс' },
                { id: 'profile', label: 'Профиль' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCameraPreset(c.id);
                  engineRef.current?.glideCamera(species, c.id);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  cameraPreset === c.id ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            title={playing ? 'Пауза (Пробел)' : 'Играть (Пробел)'}
            aria-label={playing ? 'Пауза' : 'Играть'}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !showSkeleton;
              setShowSkeleton(next);
              engineRef.current?.setSkeletonVisible(next);
            }}
            title="Показать линии скелета"
            aria-pressed={showSkeleton}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              showSkeleton ? 'bg-amber-500/20 text-amber-300' : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            <Bone className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Скелет</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !wireframe;
              setWireframe(next);
              engineRef.current?.setWireframe(next);
            }}
            title="Показать сетку"
            aria-pressed={wireframe}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              wireframe ? 'bg-amber-500/20 text-amber-300' : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Сетка</span>
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.capturePng()}
            title="Сохранить снимок PNG"
            aria-label="Снимок PNG"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            title={dockOpen ? 'Скрыть панель настроек (H)' : 'Открыть панель настроек (H)'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap cursor-pointer ml-1"
          >
            {dockOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            <span className="hidden sm:inline">{dockOpen ? 'Скрыть' : 'Панель'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Unobstructed 3D Viewport + Docked Right Inspector */}
      <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
        {/* Left: Pure 3D Viewport (Zero Overlapping Controls) */}
        <main className="relative flex-1 min-w-0 h-full bg-[#0b0e14]">
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {!meshState && isHumanoid && anatomyLoadingStage && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#11151e]/90 px-4 py-2 text-xs text-slate-200 shadow-lg backdrop-blur-sm">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
              <span>
                {anatomyLoadingStage === 'skeleton'
                  ? 'Расчёт скелета по формулам...'
                  : anatomyLoadingStage === 'tissue'
                    ? 'Расчёт мягких тканей и мышц...'
                    : anatomyLoadingStage === 'skin'
                      ? 'Построение внешней поверхности кожи...'
                      : 'Построение кожи головы...'}
              </span>
            </div>
          )}

          {!meshState && isHumanoid && anatomyBuildError && (
            <div
              role="alert"
              className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-lg border border-red-400/30 bg-[#181218]/95 px-4 py-2 text-xs text-red-200 shadow-lg"
            >
              <span>{anatomyBuildError}</span>
              <button
                type="button"
                onClick={() => setAnatomyBuildError(null)}
                className="text-red-300 hover:text-white cursor-pointer"
              >
                ×
              </button>
            </div>
          )}

          {webglError && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0c0e13]/95 p-6 text-center">
              <div className="max-w-md rounded-xl border border-white/10 bg-[#141821] p-6">
                <h2 className="text-base font-semibold text-white">Ошибка 3D-рендеринга</h2>
                <p className="mt-2 text-sm text-slate-400">{webglError}</p>
              </div>
            </div>
          )}
        </main>

        {/* Right: Full-Height Docked Inspector Sidebar */}
        {dockOpen && (
          <aside className="w-[360px] xl:w-[392px] shrink-0 h-full border-l border-white/8 bg-[#11151e] flex flex-col overflow-hidden">
            {glbError && (
              <div
                role="alert"
                className="mx-4 mt-3 flex items-start justify-between gap-2 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"
              >
                <span className="break-words">{glbError}</span>
                <button
                  type="button"
                  onClick={() => setGlbError(null)}
                  className="text-red-300 hover:text-white shrink-0 cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}
            {meshState ? (
              <MeshPanel
                state={meshState}
                onFocusFace={(focus) => {
                  const preset: CameraPreset = focus ? 'face' : 'hero';
                  setCameraPreset(preset);
                  engineRef.current?.glideCamera(species, preset);
                }}
              />
            ) : isHumanoid ? (
              <AnatomyPanel
                recipe={anatomyRecipe}
                appearance={humanAppearance}
                animId={animId}
                speed={speed}
                autoRotate={autoRotate}
                mood={mood}
                qa={anatomyQA}
                metrics={anatomyMetrics}
                onCommand={handleAnatomyCommand}
                onAppearanceChange={patchHumanAppearance}
                onReset={resetAnatomy}
                onAnimChange={(id) => {
                  setAnimId(id);
                  setPlaying(true);
                }}
                onSpeedChange={setSpeed}
                onAutoRotateChange={(v) => {
                  setAutoRotate(v);
                  engineRef.current?.setAutoRotate(v);
                }}
                onMoodChange={(m) => {
                  setMood(m);
                  engineRef.current?.updateLighting(m);
                }}
                onFocusFace={(focus) => {
                  const preset: CameraPreset = focus ? 'face' : 'hero';
                  setCameraPreset(preset);
                  engineRef.current?.glideCamera('human', preset);
                }}
                onExportGLB={downloadAnatomyGLB}
                onOpenInMeshEditor={openAnatomyInMeshEditor}
              />
            ) : (
              <>
                {/* Inspector Tabs + Quick Reset/Randomize */}
                <div className="px-4 py-2.5 border-b border-white/8 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'look', label: 'Образ', Icon: Palette },
                        { id: 'shape', label: 'Формы', Icon: Sliders },
                        { id: 'scene', label: 'Сцена', Icon: Play },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleTabChange(id)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          dockTab === id
                            ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-white/6'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={randomizeConfig}
                      title="Случайный образ"
                      aria-label="Случайный образ"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset(meta.presets[0].config)}
                      title="Сбросить образ"
                      aria-label="Сбросить образ"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Scrollable Inspector Body */}
                <div className="flex-1 overflow-y-auto studio-scroll px-4 py-4 space-y-5">
                  {/* TAB 1: LOOK, PRESETS, APPEARANCE, COLORS */}
                  {dockTab === 'look' && (
                    <>
                      {/* Presets */}
                      <section className="space-y-2">
                        <h3 className="text-xs font-semibold text-slate-200">
                          {isHumanoid ? 'Предустановки гуманоида' : 'Предустановки негуманоида'}
                        </h3>
                        {isHumanoid ? (
                          <div className="grid grid-cols-2 gap-1.5">
                            {meta.presets.map((p) => (
                              <button
                                key={p.name}
                                type="button"
                                onClick={() => applyPreset(p.config)}
                                className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-200 text-left transition-colors cursor-pointer"
                              >
                                <span
                                  className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                                  style={{ backgroundColor: p.config.primaryColor }}
                                />
                                <span className="truncate">{p.name}</span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-1.5">
                            {NON_HUMANOID_PRESETS.map((item) => {
                              const targetPreset = SPECIES_META[item.species].presets[item.presetIndex];
                              const active =
                                species === item.species &&
                                activeConfig.primaryColor.toLowerCase() === targetPreset.config.primaryColor.toLowerCase() &&
                                activeConfig.pattern === targetPreset.config.pattern;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleSelectSpecies(item.species, targetPreset.config)}
                                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                                      : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-transparent'
                                  }`}
                                >
                                  <span
                                    className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                                    style={{ backgroundColor: targetPreset.config.primaryColor }}
                                  />
                                  <span className="truncate">{item.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </section>

                      {/* Style, Gear & Accessories */}
                      <section className="pt-4 border-t border-white/8 space-y-3">
                        <h3 className="text-xs font-semibold text-slate-200">Внешность и экипировка</h3>

                        <div className="grid grid-cols-2 gap-2.5">
                          <label className="flex flex-col gap-1 text-xs">
                            <span className="text-slate-400">{meta.variantLabel}</span>
                            <select
                              value={activeConfig.styleVariant}
                              onChange={(e) => patchConfig({ styleVariant: Number(e.target.value) })}
                              className="rounded-lg border border-white/10 bg-[#171c26] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
                            >
                              {meta.variants.map((v, i) => (
                                <option key={v} value={i}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="flex flex-col gap-1 text-xs">
                            <span className="text-slate-400">{meta.secondaryVariantLabel}</span>
                            <select
                              value={Math.min(activeConfig.secondaryVariant, secondaryOptions.length - 1)}
                              onChange={(e) => patchConfig({ secondaryVariant: Number(e.target.value) })}
                              className="rounded-lg border border-white/10 bg-[#171c26] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
                            >
                              {secondaryOptions.map((v, i) => (
                                <option key={v} value={i}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <label className="flex flex-col gap-1 text-xs">
                          <span className="text-slate-400">{meta.gearLabel}</span>
                          <select
                            value={activeConfig.gearVariant}
                            onChange={(e) => patchConfig({ gearVariant: Number(e.target.value) })}
                            className="rounded-lg border border-white/10 bg-[#171c26] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
                          >
                            {meta.gears.map((g, i) => (
                              <option key={g} value={i}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </label>

                        {isHumanoid && (
                          <div className="space-y-2.5 pt-1">
                            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={activeConfig.glasses === 1}
                                onChange={(e) => patchConfig({ glasses: Number(e.target.checked) })}
                                className="accent-amber-500 cursor-pointer"
                              />
                              <span>Очки</span>
                            </label>

                            <div className="space-y-1">
                              <span className="text-xs text-slate-400">Отметины на лице</span>
                              <div className="grid grid-cols-4 gap-1">
                                {(
                                  [
                                    { id: 'none', label: 'Чисто' },
                                    { id: 'scar', label: 'Шрам' },
                                    { id: 'warpaint', label: 'Раскрас' },
                                    { id: 'runes', label: 'Руны' },
                                  ] as const
                                ).map((mk) => (
                                  <button
                                    key={mk.id}
                                    type="button"
                                    onClick={() => patchConfig({ faceMarking: mk.id })}
                                    className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                      activeConfig.faceMarking === mk.id
                                        ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                                    }`}
                                  >
                                    {mk.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </section>

                      {/* Colors & Material (only genuinely wired fields!) */}
                      <section className="pt-4 border-t border-white/8 space-y-3">
                        <h3 className="text-xs font-semibold text-slate-200">Цвета и материал</h3>

                        {isHumanoid && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-400">Тон кожи</span>
                            <div className="flex items-center gap-1.5">
                              {FITZPATRICK_TONES.map((t) => (
                                <button
                                  key={t.hex}
                                  type="button"
                                  title={t.label}
                                  onClick={() => patchConfig({ primaryColor: t.hex })}
                                  className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                                    activeConfig.primaryColor.toLowerCase() === t.hex.toLowerCase()
                                      ? 'border-amber-400 scale-115 ring-1 ring-amber-400/60'
                                      : 'border-white/25 hover:scale-105'
                                  }`}
                                  style={{ backgroundColor: t.hex }}
                                />
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              { key: 'primaryColor' as const, label: meta.primaryLabel },
                              { key: 'secondaryColor' as const, label: meta.secondaryLabel },
                              { key: 'accentColor' as const, label: meta.accentLabel },
                              { key: 'eyeColor' as const, label: activeConfig.heterochromia ? 'Левый глаз' : meta.eyeLabel },
                              ...(showGlowColor ? [{ key: 'glowColor' as const, label: meta.glowLabel }] : []),
                            ]
                          ).map(({ key, label }) => (
                            <label
                              key={key}
                              className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 cursor-pointer hover:bg-white/10 transition-colors"
                            >
                              <input
                                type="color"
                                value={activeConfig[key]}
                                onChange={(e) => patchConfig({ [key]: e.target.value })}
                                className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                              />
                              <span className="truncate text-xs text-slate-200">{label}</span>
                            </label>
                          ))}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeConfig.heterochromia}
                              onChange={(e) => patchConfig({ heterochromia: e.target.checked })}
                              className="accent-amber-500 cursor-pointer"
                            />
                            <span>Разный цвет глаз</span>
                          </label>

                          {activeConfig.heterochromia && (
                            <label className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-xs text-slate-200 cursor-pointer">
                              <input
                                type="color"
                                value={activeConfig.eyeColorR}
                                onChange={(e) => patchConfig({ eyeColorR: e.target.value })}
                                className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                              />
                              <span>Правый</span>
                            </label>
                          )}
                        </div>

                        {showGlowIntensity && (
                          <StudioSlider
                            label="Интенсивность свечения"
                            value={activeConfig.glowIntensity}
                            min={0}
                            max={1.5}
                            step={0.05}
                            defaultValue={0.65}
                            format={(v) => `${Math.round(v * 100)}%`}
                            onChange={(v) => patchConfig({ glowIntensity: v })}
                          />
                        )}

                        {showPattern && (
                          <div className="space-y-1.5">
                            <span className="text-xs text-slate-400">Поверхность / узор</span>
                            <div className="flex flex-wrap gap-1.5">
                              {meta.patterns.map((pt) => (
                                <button
                                  key={pt.id}
                                  type="button"
                                  onClick={() => patchConfig({ pattern: pt.id })}
                                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                                    activeConfig.pattern === pt.id
                                      ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                                      : 'bg-white/6 text-slate-300 hover:bg-white/12'
                                  }`}
                                >
                                  {pt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <label className="flex flex-col gap-1 text-xs">
                          <span className="text-slate-400">Фактура материала</span>
                          <select
                            value={activeConfig.finish}
                            onChange={(e) => patchConfig({ finish: e.target.value as AppearanceConfig['finish'] })}
                            className="rounded-lg border border-white/10 bg-[#171c26] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
                          >
                            <option value="matte">Матовая</option>
                            <option value="satin">Сатин</option>
                            <option value="metallic">Металл</option>
                          </select>
                        </label>
                      </section>

                      {/* Human Skin Details */}
                      {isHumanoid && (
                        <section className="pt-4 border-t border-white/8 space-y-1">
                          <h3 className="text-xs font-semibold text-slate-200 mb-1">Детали кожи</h3>
                          <StudioSlider
                            label="Румянец"
                            value={activeConfig.blush}
                            min={0}
                            max={1}
                            step={0.05}
                            defaultValue={0.35}
                            onChange={(v) => patchConfig({ blush: v })}
                          />
                          <StudioSlider
                            label="Веснушки"
                            value={activeConfig.freckles}
                            min={0}
                            max={1}
                            step={0.05}
                            defaultValue={0.12}
                            onChange={(v) => patchConfig({ freckles: v })}
                          />
                          <StudioSlider
                            label="Щетина"
                            value={activeConfig.stubble}
                            min={0}
                            max={1}
                            step={0.05}
                            defaultValue={0.22}
                            onChange={(v) => patchConfig({ stubble: v })}
                          />
                        </section>
                      )}
                    </>
                  )}

                  {/* TAB 2: ERGONOMIC BODY & FACE SLIDERS */}
                  {dockTab === 'shape' && (
                    <>
                      {/* Body Proportions */}
                      <section className="space-y-1">
                        <h3 className="text-xs font-semibold text-slate-200 mb-1">Пропорции тела</h3>
                        <StudioSlider
                          label="Рост / Масштаб"
                          value={activeConfig.scale}
                          min={0.78}
                          max={1.28}
                          step={0.01}
                          defaultValue={1}
                          onChange={(v) => patchConfig({ scale: v })}
                        />
                        <StudioSlider
                          label="Телосложение"
                          value={activeConfig.build}
                          min={0.8}
                          max={1.3}
                          step={0.01}
                          defaultValue={1}
                          onChange={(v) => patchConfig({ build: v })}
                        />
                        <StudioSlider
                          label="Ширина плеч / груди"
                          value={activeConfig.shoulderWidth}
                          min={0.82}
                          max={1.32}
                          step={0.01}
                          defaultValue={1}
                          onChange={(v) => patchConfig({ shoulderWidth: v })}
                        />
                        <StudioSlider
                          label={meta.featureLabel}
                          value={activeConfig.featureScale}
                          min={0.7}
                          max={1.35}
                          step={0.01}
                          defaultValue={1}
                          onChange={(v) => patchConfig({ featureScale: v })}
                        />
                      </section>

                      {/* Head / Face Morphs */}
                      <section className="pt-4 border-t border-white/8 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-slate-200">
                            {isHumanoid ? 'Черты лица' : 'Морфы головы'}
                          </h3>
                          <button
                            type="button"
                            onClick={resetFaceMorphs}
                            className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Сбросить</span>
                          </button>
                        </div>

                        {isHumanoid && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1 flex-wrap">
                              {HUMAN_MORPH_GROUPS.map((grp) => (
                                <button
                                  key={grp.id}
                                  type="button"
                                  onClick={() => setMorphGroup(grp.id)}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                    morphGroup === grp.id
                                      ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                                      : 'bg-white/6 text-slate-300 hover:bg-white/12'
                                  }`}
                                >
                                  {grp.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="space-y-1">
                          {(isHumanoid
                            ? activeMorphGroup.keys.map((key) => ({
                                key,
                                label: morphLabelByKey.get(key) ?? key,
                              }))
                            : meta.morphLabels
                          ).map(({ key, label }) => (
                            <StudioSlider
                              key={key}
                              label={label}
                              value={activeConfig.faceMorphs[key]}
                              min={-1}
                              max={1}
                              step={0.02}
                              defaultValue={0}
                              onChange={(v) => patchMorph(key, v)}
                            />
                          ))}
                        </div>

                        {isHumanoid && (
                          <div className="pt-2 border-t border-white/8">
                            <PortraitEditor />
                          </div>
                        )}
                      </section>
                    </>
                  )}

                  {/* TAB 3: ANIMATIONS, LIGHTING & SAVE */}
                  {dockTab === 'scene' && (
                    <>
                      <section className="space-y-3">
                        <h3 className="text-xs font-semibold text-slate-200">Анимация</h3>
                        <div className="grid grid-cols-2 gap-1.5">
                          {meta.animations.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => setAnimId(a.id)}
                              className={`px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                                animId === a.id
                                  ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                                  : 'bg-white/5 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              {a.label}
                            </button>
                          ))}
                        </div>

                        <StudioSlider
                          label="Скорость анимации"
                          value={speed}
                          min={0.2}
                          max={2.0}
                          step={0.05}
                          defaultValue={1.0}
                          format={(v) => `${v.toFixed(1)}×`}
                          onChange={(v) => setSpeed(v)}
                        />

                        <button
                          type="button"
                          onClick={() => {
                            const next = !autoRotate;
                            setAutoRotate(next);
                            engineRef.current?.setAutoRotate(next);
                          }}
                          className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            autoRotate
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-transparent'
                          }`}
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>{autoRotate ? 'Остановить вращение подиума' : 'Вращение подиума'}</span>
                        </button>
                      </section>

                      <section className="pt-4 border-t border-white/8 space-y-2">
                        <h3 className="text-xs font-semibold text-slate-200">Освещение</h3>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(Object.keys(LIGHTING_MOODS) as LightingMood[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                setMood(m);
                                engineRef.current?.updateLighting(m);
                              }}
                              className={`px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                                mood === m
                                  ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                                  : 'bg-white/5 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              {LIGHTING_MOODS[m].label}
                            </button>
                          ))}
                        </div>
                      </section>

                      <section className="pt-4 border-t border-white/8 space-y-2">
                        <h3 className="text-xs font-semibold text-slate-200">Сохранение</h3>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={saveAllToStorage}
                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savedNotice ?? 'Сохранить'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => engineRef.current?.capturePng()}
                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-[#0c0e12] transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Снимок PNG</span>
                          </button>
                        </div>
                      </section>
                    </>
                  )}
                </div>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
