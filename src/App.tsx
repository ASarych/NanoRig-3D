import {bindBody,motionClip,rigGLB,library,defaults,motions,builds} from './rig.mjs';
import {cleanMesh} from './mesh';
import {MeshPanel,type MeshAPI,type MeshState} from './MeshPanel';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Bone,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Grid3X3,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shield,
  Shuffle,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  AppearanceConfig,
  RigInstance,
  SPECIES_META,
  SpeciesId,
  createSpeciesRig,
} from './creatures';
import { FaceMorphs } from './sculpt';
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

type DockTab = 'face' | 'body' | 'surface' | 'studio';
type LightingMood = 'forge' | 'studio' | 'sunset' | 'moon';
type CameraPreset = 'hero' | 'face' | 'torso' | 'profile' | 'top';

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
  if (preset === 'top') {
    const dist = Math.hypot(hx, hz) * 1.12;
    return { pos: [0.2, ty + dist * 1.05, dist * 0.45], target: [tx, ty, tz] };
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
  const [dockTab, setDockTab] = useState<DockTab>('surface');
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const activeConfig = configs[species];
  const meta = SPECIES_META[species];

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

    let source:ReturnType<typeof cleanMesh>|undefined;
    let model:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>|undefined;
    let record:MeshState|null=null;
    let fitBody:ReturnType<typeof bindBody>|undefined;
    let fitted:ReturnType<ReturnType<typeof bindBody>>|undefined;
    let cycle:ReturnType<typeof motionClip>|undefined;
    let helper:THREE.SkeletonHelper|undefined;
    let clock=0;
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
    const blendQ=new Float32Array(4);
    function preview(next:MeshState){
      if(!model||!source)throw Error('Load a mesh first');
      const active=next.mode!=='static';
      if(active&&!fitBody)fitBody=bindBody(source,{equipment:next.equipment});
      const rig=active?fitBody!():undefined;
      const walk=rig&&motions.includes(next.mode)?motionClip(rig,next.mode,next):undefined;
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
        const skin=obj as THREE.SkinnedMesh;
        skin.bind(new THREE.Skeleton(bones),new THREE.Matrix4());
        skin.frustumCulled=false;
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
      const skeleton=(model as THREE.SkinnedMesh).skeleton;
      skeleton.bones.forEach((b,i)=>{
        b.position.fromArray(rig.local[i]);b.quaternion.identity();
        const p=rig.points[i];
        skeleton.boneInverses[i].makeTranslation(-p[0],-p[1],-p[2]);
      });
      fitted=rig;cycle=walk;poseMesh();
    }
    function paintEquipment(id:string|null,rig?:ReturnType<ReturnType<typeof bindBody>>){
      if(!source||!model)throw Error('Load a mesh first');
      let colors=source.colors;
      if(id!==null){
        const gear=rig?.equipment,part=(gear?.parts.findIndex(p=>p.id===id)??-1)+1;
        if(!part||!gear)throw Error('Unknown equipment patch: '+id);
        colors=colors.slice();
        for(let i=0;i<gear.labels.length;i++)if(gear.labels[i]===part){
          colors[4*i]=65535;colors[4*i+1]=18000;colors[4*i+2]=2000;
        }
      }
      const attr=model.geometry.getAttribute('color') as THREE.BufferAttribute;
      attr.array=colors;attr.needsUpdate=true;
    }
    function clearMesh() {
      if(!model) return;
      removeBones();fitBody=undefined;clock=0;
      scene.remove(model);
      model.geometry.dispose();
      model.material.dispose();
      model=undefined;source=undefined;record=null;
      if(currentRig){
        currentRig.group.visible=true;
        currentRig.skeletonHelper.visible=stateRef.current.showSkeleton;
      }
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
        g.setIndex(new THREE.BufferAttribute(next.index,1));
        const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.77,
          side:THREE.DoubleSide,wireframe:stateRef.current.wireframe});
        const obj=new THREE.Mesh(g,mat);
        const factor=1.8/Math.max(...max.map((x,k)=>x-min[k]));
        obj.scale.setScalar(factor);
        obj.position.set(-(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2).multiplyScalar(factor);
        obj.castShadow=obj.receiveShadow=true;
        clearMesh();
        source=next;model=obj;scene.add(obj);
        if(currentRig){currentRig.group.visible=false;currentRig.skeletonHelper.visible=false}
        const q=next.info.quality;
        const warning=q.open||q.nonManifold||q.parts>1?
          `Частей: ${q.parts} · открытых рёбер: ${q.open} · рёбер с >2 гранями: ${q.nonManifold}`:'';
        record={name,vertices,triangles,edit:{},warning,equipment:true,highlighted:null,mode:'static',profile:'neutral',stride:.52,seconds:1.12,hipSwing:1,bow:0};
        setMeshState(record);setDockOpen(true);setDockTab('surface');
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
        preview(record);
        record={...record,edit:source.read()};
        setMeshState(record);
        return structuredClone(record);
      },
      patch(delta){return meshAPI.apply({...record?.edit,...delta})},
      motion(mode,settings={}){
        if(!record||!['static','rig',...motions].includes(mode))throw Error('Unknown motion or missing mesh');
        const profile=settings.profile??record.profile;
        if(!builds.includes(profile))throw Error('Unknown profile');
        const reset=record.mode!==mode||profile!==record.profile;
        const preset=reset?defaults(motions.includes(mode)?mode:'walk'):record;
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
        const fit=settings===undefined&&fitBody?fitBody:bindBody(source,{equipment});
        const rig=fit(),parts=rig.equipment.parts;
        const highlighted=parts.some(p=>p.id===record!.highlighted)?record.highlighted:null;
        const next={...record,equipment,equipmentParts:parts,highlighted};
        fitBody=fit;
        preview(next);
        if(record.highlighted!==null)paintEquipment(highlighted,rig);
        record=next;setMeshState(next);
        return structuredClone(next);
      },
      highlight(id){
        if(!record||!source)throw Error('Load a mesh first');
        const rig=id===null?undefined:(fitBody??=bindBody(source,{equipment:record.equipment}))();
        paintEquipment(id,rig);
        record={...record,highlighted:id,equipmentParts:rig?.equipment.parts??record.equipmentParts};
        setMeshState(record);
        return structuredClone(record);
      },
      library(profile=record?.profile){
        if(!source||!profile||!record)throw Error('Load a mesh first');
        fitBody??=bindBody(source,{equipment:record.equipment});
        const rig=fitBody();
        return rigGLB(source,rig,library(rig,profile));
      },
      exportGLB(){if(!source) throw Error('Load a mesh first');return fitted?rigGLB(source,fitted,cycle):source.exportGLB()}
    };

    const rebuildSpecies = (sp: SpeciesId, cfg: AppearanceConfig) => {
      clearMesh();
      if (currentRig) {
        scene.remove(currentRig.group);
        scene.remove(currentRig.skeletonHelper);
        currentRig.dispose();
      }
      renderer.toneMappingExposure = sp === 'human' ? .93 : 1.16;
      scene.environmentIntensity = sp === 'human' ? .18 : 1;
      keyLight.position.set(...(sp === 'human' ? [6,4.5,4.8] : [4.2,6.5,5.4]) as [number,number,number]);
      if (sp === 'human') fillLight.position.set(-3,2,5);
      else fillLight.position.set(-3.8,1.6,3.2);
      currentRig = createSpeciesRig(sp, cfg, maxAniso);
      currentRig.skeletonHelper.visible = stateRef.current.showSkeleton;
      currentRig.setWireframe(stateRef.current.wireframe);
      scene.add(currentRig.group);
      scene.add(currentRig.skeletonHelper);

      const sSize = SPECIES_META[sp].shadowSize * cfg.scale;
      shadowPlane.scale.set(sSize, 1, sSize);
      const pedScale = sp === 'dragon' ? 1.45 : sp === 'cat' ? 0.52 : sp === 'dog' ? 0.72 : 0.62;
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
      const { pos, target } = getCameraCoords(sp, preset);
      camGoalPos.set(...pos);
      camGoalTarget.set(...target);
      if (sp === 'human' && (preset === 'face' || preset === 'torso') && currentRig) {
        const cfg = stateRef.current.config;
        const center = currentRig.bones[preset === 'face' ? 'head' : 'chest'].getWorldPosition(new THREE.Vector3());
        if (preset === 'face') center.y += .06 * cfg.scale;
        camGoalPos.sub(camGoalTarget).multiplyScalar(cfg.scale).add(center);
        camGoalTarget.copy(center);
      }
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
        if(helper) helper.visible=v;
        if (currentRig) currentRig.skeletonHelper.visible = !model && v;
      },
      setWireframe: (v) => {
        if(model) model.material.wireframe=v;
        if (currentRig) currentRig.setWireframe(v);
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
    };

    const human = () => {
      if(model) throw Error('Use nanoRig.mesh or close the imported mesh');
      if (!currentRig || stateRef.current.species !== 'human') throw Error('Select human first');
      return currentRig;
    };
    window.nanoRig = {
      mesh:meshAPI,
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
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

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

      if (currentRig && !model) {
        currentRig.update(simTime, st.playing ? rawDt * st.speed : 0, st.animId, st.config);
        const sSize = SPECIES_META[st.species].shadowSize * st.config.scale;
        shadowPlane.scale.set(sSize, 1, sSize);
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
      clearMesh();
      delete window.nanoRig;
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      currentRig?.dispose();
      envTex.dispose();
      pedTex.dispose();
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

  const handleSelectSpecies = (next: SpeciesId) => {
    if (next === species) return;
    setSpecies(next);
    setAnimId('idle');
    setCameraPreset('hero');
    stateRef.current.species = next;
    stateRef.current.animId = 'idle';
    stateRef.current.config = configs[next];
    engineRef.current?.rebuildSpecies(next, configs[next]);
    engineRef.current?.glideCamera(next, 'hero');
  };

  const handleTabChange = (nextTab: DockTab) => {
    setDockTab(nextTab);
    // Smart AAA RPG camera framing when entering Face Sculpt vs Body/Studio!
    if (nextTab === 'face') {
      setCameraPreset('face');
      engineRef.current?.glideCamera(species, 'face');
    } else if (cameraPreset === 'face') {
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
      secondaryVariant: Math.floor(Math.random() * meta.secondaryVariants.length),
      gearVariant: Math.floor(Math.random() * meta.gears.length),
      scale: Number((0.92 + Math.random() * 0.16).toFixed(2)),
      build: Number((0.90 + Math.random() * 0.24).toFixed(2)),
      shoulderWidth: Number((0.92 + Math.random() * 0.22).toFixed(2)),
      featureScale: Number((0.88 + Math.random() * 0.28).toFixed(2)),
      blush: Number((0.18 + Math.random() * 0.45).toFixed(2)),
      freckles: Number((Math.random() * 0.45).toFixed(2)),
      stubble: Number((Math.random() * 0.65).toFixed(2)),
      faceMorphs: {
        ...SPECIES_META.human.presets[0].config.faceMorphs,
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

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0c0e13] select-none">
      {/* Isolated WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0c0e13]/95 p-6 text-center">
          <div className="max-w-md rounded-xl border border-white/10 bg-[#141821] p-6">
            <h2 className="text-base font-semibold text-white">Ошибка 3D-рендеринга</h2>
            <p className="mt-2 text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top Bar */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="pointer-events-auto flex flex-col">
          <span className="text-base font-semibold tracking-tight text-white whitespace-nowrap">
            NanoRig 3D
          </span>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
            <span>{meta.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{meta.subtitle}</span>
          </div>
        </div>

        <nav
          aria-label="Выбор модели"
          className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/10 bg-[#101319]/94 p-1 shadow-xl"
        >
          {(['human', 'dragon', 'dog', 'cat'] as SpeciesId[]).map((id) => {
            const active = species === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectSpecies(id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/6'
                }`}
              >
                {SPECIES_META[id].label}
              </button>
            );
          })}
        </nav>

        {/* Quick Camera Angle Pills in Top-Right for Instant Inspection */}
        <div className="pointer-events-auto hidden lg:flex items-center gap-1 rounded-xl border border-white/10 bg-[#101319]/92 p-1">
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
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                cameraPreset === c.id
                  ? 'bg-white/16 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </header>

      {/* Unified Collapsible AAA Character Creator Bottom Dock */}
      <div
        className={`pointer-events-none fixed bottom-4 left-1/2 z-20 w-[95vw] max-w-[980px] -translate-x-1/2 transition-transform duration-200 ease-out ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-34px)]'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="pointer-events-auto flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/10 bg-[#101319]/96 px-4 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Скрыть редактор (H)' : 'Открыть редактор (H)'}</span>
          </button>
        </div>

        <section className="pointer-events-auto rounded-2xl border border-white/10 bg-[#101319]/96 shadow-2xl overflow-hidden">
          {/* Dock Header Tabs + Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-2.5">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'surface', label: 'Образ и цвета', Icon: Palette },
                  { id: 'face', label: 'Лицо и голова', Icon: Eye },
                  { id: 'body', label: 'Тело и экипировка', Icon: Shield },
                  { id: 'studio', label: 'Анимация и свет', Icon: Camera },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !showSkeleton;
                  setShowSkeleton(next);
                  engineRef.current?.setSkeletonVisible(next);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  showSkeleton
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                    : 'text-slate-300 hover:bg-white/6 border border-transparent'
                }`}
              >
                <Bone className="w-3.5 h-3.5" />
                <span>Скелет</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !wireframe;
                  setWireframe(next);
                  engineRef.current?.setWireframe(next);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  wireframe
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                    : 'text-slate-300 hover:bg-white/6 border border-transparent'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                <span>Сетка</span>
              </button>

              <button
                type="button"
                onClick={randomizeConfig}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Случайно</span>
              </button>

              <button
                type="button"
                onClick={() => applyPreset(meta.presets[0].config)}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/6 transition-colors cursor-pointer"
                title="Сбросить образ"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Tab Body */}
          <div className="px-4 py-3.5 max-h-[250px] overflow-y-auto">
            {/* TAB 1: SURFACE, PRESETS, COLORS, HETEROCHROMIA, GLOW */}
            {(meshState || dockTab === 'surface') && <MeshPanel state={meshState}/>}
            {!meshState && dockTab === 'surface' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-400 mr-1">Пресеты:</span>
                    {meta.presets.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => applyPreset(p.config)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/14 text-xs text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: p.config.primaryColor }}
                        />
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {meta.patterns.map((pt) => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => patchConfig({ pattern: pt.id })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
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

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 items-center">
                  {(
                    [
                      { key: 'primaryColor', label: meta.primaryLabel },
                      { key: 'secondaryColor', label: meta.secondaryLabel },
                      { key: 'accentColor', label: meta.accentLabel },
                      { key: 'eyeColor', label: activeConfig.heterochromia ? 'Левый глаз' : meta.eyeLabel },
                      { key: 'glowColor', label: meta.glowLabel },
                    ] as const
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
                      <span className="truncate text-[11px] text-slate-300">{label}</span>
                    </label>
                  ))}

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Фактура"
                      value={activeConfig.finish}
                      onChange={(e) => patchConfig({ finish: e.target.value as AppearanceConfig['finish'] })}
                      className="w-full rounded-lg border border-white/10 bg-[#171b24] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="matte">Матовый</option>
                      <option value="satin">Сатин</option>
                      <option value="metallic">Металл</option>
                    </select>
                  </div>
                </div>

                {/* Heterochromia + Glow + Quick Animations */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/6">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeConfig.heterochromia}
                        onChange={(e) => patchConfig({ heterochromia: e.target.checked })}
                        className="accent-amber-500 cursor-pointer"
                      />
                      <span>Гетерохромия глаз</span>
                    </label>

                    {activeConfig.heterochromia && (
                      <label className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="color"
                          value={activeConfig.eyeColorR}
                          onChange={(e) => patchConfig({ eyeColorR: e.target.value })}
                          className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <span>Правый глаз</span>
                      </label>
                    )}

                    <label className="flex items-center gap-2 text-xs text-slate-400">
                      <span>Свечение</span>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={activeConfig.glowIntensity}
                        onChange={(e) => patchConfig({ glowIntensity: Number(e.target.value) })}
                        className="studio-slider w-20"
                      />
                      <span className="font-mono-num text-slate-300 w-8">
                        {Math.round(activeConfig.glowIntensity * 100)}%
                      </span>
                    </label>
                  </div>

                  {/* Quick Animation Strip */}
                  <div className="flex flex-wrap items-center gap-1">
                    {!meshState && meta.animations.slice(0, 4).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setAnimId(a.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          animId === a.id
                            ? 'bg-white/18 text-white'
                            : 'bg-white/5 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: AAA RPG FACE & HEAD SCULPT */}
            {!meshState && dockTab === 'face' && (
              <div className="flex flex-col gap-3">
                {species === 'human' && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-white/6">
                    <PortraitEditor />
                    <label><input type="checkbox" checked={!!activeConfig.glasses}
                      onChange={e => patchConfig({glasses: Number(e.target.checked)})} /> Очки</label>
                    <span className="text-xs text-slate-400 mr-1">Антропотип:</span>
                    {meta.presets.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => applyPreset(p.config)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/14 text-xs text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: p.config.primaryColor }}
                        />
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-400">
                    <span>{meta.variantLabel}:</span>
                    <select
                      value={activeConfig.styleVariant}
                      onChange={(e) => patchConfig({ styleVariant: Number(e.target.value) })}
                      className="rounded-lg border border-white/10 bg-[#171b24] px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-amber-500 cursor-pointer"
                    >
                      {meta.variants.map((v, i) => (
                        <option key={v} value={i}>{v}</option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-400">
                    <span>{meta.secondaryVariantLabel}:</span>
                    <select
                      value={activeConfig.secondaryVariant}
                      onChange={(e) => patchConfig({ secondaryVariant: Number(e.target.value) })}
                      className="rounded-lg border border-white/10 bg-[#171b24] px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-amber-500 cursor-pointer"
                    >
                      {meta.secondaryVariants.map((v, i) => (
                        <option key={v} value={i}>{v}</option>
                      ))}
                    </select>
                  </label>

                  {species === 'human' && (
                    <div className="flex items-center gap-1 ml-auto">
                      <span className="text-xs text-slate-400 mr-1">Отметины:</span>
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
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            activeConfig.faceMarking === mk.id
                              ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                              : 'bg-white/6 text-slate-300 hover:bg-white/12'
                          }`}
                        >
                          {mk.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Photographic Human Skin Detail Controls: Fitzpatrick Swatches + Blush / Freckles / Stubble */}
                {species === 'human' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1.5 border-t border-white/6">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 mr-0.5">Тон кожи:</span>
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

                    <div className="flex flex-wrap items-center gap-4">
                      {(
                        [
                          { key: 'blush', label: 'Румянец' },
                          { key: 'freckles', label: 'Веснушки' },
                          { key: 'stubble', label: 'Щетина' },
                        ] as const
                      ).map(({ key, label }) => (
                        <label key={key} className="flex items-center gap-2 text-[11px] text-slate-300">
                          <span>{label}</span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={activeConfig[key]}
                            onChange={(e) => patchConfig({ [key]: Number(e.target.value) })}
                            className="studio-slider w-16"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Live Vertex Face/Skull Sculpt Sliders */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-2.5">
                  {meta.morphLabels.map(({ key, label }) => {
                    const val = activeConfig.faceMorphs[key];
                    return (
                      <label key={key} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300">{label}</span>
                          <span className="font-mono-num text-amber-400">
                            {val > 0 ? `+${Math.round(val * 100)}` : Math.round(val * 100)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={val}
                          onChange={(e) => patchMorph(key, Number(e.target.value))}
                          className="studio-slider w-full"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: BODY PROPORTIONS & RPG EQUIPMENT */}
            {!meshState && dockTab === 'body' && (
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400 mr-1">{meta.gearLabel}:</span>
                  {meta.gears.map((gLabel, idx) => (
                    <button
                      key={gLabel}
                      type="button"
                      onClick={() => patchConfig({ gearVariant: idx })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        activeConfig.gearVariant === idx
                          ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                          : 'bg-white/6 text-slate-200 hover:bg-white/12'
                      }`}
                    >
                      {gLabel}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-center">
                  {(
                    [
                      { key: 'scale', label: 'Рост / Масштаб', min: 0.78, max: 1.28 },
                      { key: 'build', label: 'Мускулатура', min: 0.8, max: 1.3 },
                      { key: 'shoulderWidth', label: 'Ширина груди / плеч', min: 0.82, max: 1.32 },
                      { key: 'featureScale', label: meta.featureLabel, min: 0.7, max: 1.35 },
                    ] as const
                  ).map(({ key, label, min, max }) => (
                    <label key={key} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300 truncate">{label}</span>
                        <span className="font-mono-num text-amber-400">
                          {Math.round(activeConfig[key] * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={0.01}
                        value={activeConfig[key]}
                        onChange={(e) => patchConfig({ [key]: Number(e.target.value) })}
                        className="studio-slider w-full"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: ANIMATIONS, LIGHTING, CAMERA, SAVE & EXPORT */}
            {dockTab === 'studio' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!meshState && meta.animations.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setAnimId(a.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          animId === a.id
                            ? 'bg-amber-500 text-[#0c0e12] font-semibold'
                            : 'bg-white/6 text-slate-200 hover:bg-white/12'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPlaying((p) => !p)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-white cursor-pointer"
                    >
                      {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{playing ? 'Пауза' : 'Играть'}</span>
                    </button>

                    <label className="flex items-center gap-2 text-xs text-slate-400">
                      <Sliders className="w-3.5 h-3.5" />
                      <input
                        type="range"
                        min={0.2}
                        max={2.0}
                        step={0.05}
                        value={speed}
                        onChange={(e) => setSpeed(Number(e.target.value))}
                        className="studio-slider w-20"
                      />
                      <span className="font-mono-num w-9 text-right text-slate-200">{speed.toFixed(1)}×</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/6">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-slate-400" />
                    {(Object.keys(LIGHTING_MOODS) as LightingMood[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMood(m);
                          engineRef.current?.updateLighting(m);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          mood === m ? 'bg-white/18 text-white' : 'bg-white/5 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {LIGHTING_MOODS[m].label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !autoRotate;
                        setAutoRotate(next);
                        engineRef.current?.setAutoRotate(next);
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        autoRotate
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                          : 'bg-white/6 text-slate-300 hover:bg-white/12 border border-transparent'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Подиум</span>
                    </button>

                    <button
                      type="button"
                      onClick={saveAllToStorage}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savedNotice ?? 'Сохранить'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => engineRef.current?.capturePng()}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-[#0c0e12] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
