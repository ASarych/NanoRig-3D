// Agent contract. All pose values are absolute. Missing channels retain their value.
export const FACE_SIDES = ['Left', 'Right'] as const;
export type FaceSide = typeof FACE_SIDES[number];
const single = ['jawOpen','jawSide','jawForward','browInnerUp','pucker','mouthSide',
  'upperLipRoll','lowerLipRoll','chinRaise','tongueOut','tongueUp','tongueSide','tongueCurl',
  'noseRaise','upperLipCenter','lowerLipCenter','lipPressCenter','lipFunnelCenter'] as const;
const paired = ['gazeX','gazeY','blink','wide','squint','upperLid','lowerLid',
  'browInner','browMid','browOuter','browKnit','noseSneer','nostrilFlare',
  'cheekRaise','cheekPuff','cheekHollow','smile','frown','dimple','stretch',
  'upperLipRaise','lowerLipDrop','lipPress','lipFunnel'] as const;
export type FaceKey = typeof single[number] | `${typeof paired[number]}${FaceSide}`;
export type FacePose = Partial<Record<FaceKey, number>>;
type FaceLink = {from: FaceKey; to: FaceKey; gain: number};
export const FACE_KEYS: FaceKey[] = [...single,
  ...FACE_SIDES.flatMap(side => paired.map(k => `${k}${side}` as const))];
const signed = /^(jawSide|jawForward|mouthSide|upperLipRoll|lowerLipRoll|tongueSide|tongueUp|tongueCurl|gaze|upperLid|lowerLid|browInner(?!Up)|browMid|browOuter)/;
export const faceMin = (k: FaceKey) => signed.test(k) ? -1 : 0;
export const DEFAULT_FACE_LINKS: FaceLink[] = [
  ...FACE_SIDES.flatMap((s): FaceLink[] => [
    {from:`smile${s}`,to:`cheekRaise${s}`,gain:.52},
    {from:`cheekRaise${s}`,to:`squint${s}`,gain:.32},
    {from:`noseSneer${s}`,to:`upperLipRaise${s}`,gain:.48},
    {from:`noseSneer${s}`,to:'noseRaise',gain:.5},
    {from:`upperLipRaise${s}`,to:'upperLipCenter',gain:.5},
    {from:`lowerLipDrop${s}`,to:'lowerLipCenter',gain:.5},
    {from:`lipPress${s}`,to:'lipPressCenter',gain:.5},
    {from:`lipFunnel${s}`,to:'lipFunnelCenter',gain:.5},
    {from:`gazeY${s}`,to:`upperLid${s}`,gain:.38},
    {from:'pucker',to:`lipFunnel${s}`,gain:.56},
  ]),
];

// Slot 0 reuses the existing head. Names and order are stable across profiles and modes.
const both = (parts: string[]) => FACE_SIDES.flatMap(s => parts.map(p => p + s));
export const FACE_BONES = ['jaw',...both(['eye']),
  ...both(['lidUpperIn','lidUpperMid','lidUpperOut','lidLowerIn','lidLowerMid','lidLowerOut']),
  ...both(['browIn','browInner','browMid','browOuter','browTail']),
  'noseBridge','noseTip','noseBase',...both(['nostril']),
  ...both(['cheekHigh','cheekMid','cheekLow','cheekOuter']),
  'lipUpper','lipLower',...both(['lipUpper1','lipUpper2','lipUpper3','lipUpper4',
    'lipLower1','lipLower2','lipLower3','lipLower4','corner']),
  'chin',...both(['chin']),'tongue1','tongue2','tongue3','tongue4','tongue5'];
const motion = {dxMm:30,dyMm:30,dzMm:30,rxDeg:90,ryDeg:90,rzDeg:90};
const fitting = {dxMm:20,dyMm:20,dzMm:20,radius:2.5,strength:4};
export type BoneMotion = Partial<Record<keyof typeof motion, number>>;
export type BoneFit = Partial<Record<keyof typeof fitting, number>>;
type ByBone<T> = Record<string,T>;
export type VertexWeights = Record<string,number>;
type Weights<T> = {meshId:string; vertices:Record<string,T>};
export interface FaceState {
  pose?: FacePose;
  linked?: boolean;
  links?: FaceLink[];
  locks?: FaceKey[];
  bones?: ByBone<BoneMotion>;
  fit?: ByBone<BoneFit>;
  weights?: Weights<VertexWeights>;
}
export interface FaceCommand {
  facePose?: FacePose;
  faceLinked?: boolean | null;
  faceLinks?: FaceLink[] | null;
  faceLocks?: FaceKey[];
  faceBones?: ByBone<BoneMotion | null>;
  faceFit?: ByBone<BoneFit | null>;
  faceWeights?: Weights<VertexWeights | null> | null;
}
export const FACE_COMMANDS = ['facePose','faceLinked','faceLinks','faceLocks','faceBones','faceFit','faceWeights'];
const slot = (key: string) => key === 'radius' || key === 'strength' ? 1 : 0;
const lower = (key: string, max: number) => key === 'radius' ? .25 : key === 'strength' ? 0 : -max;
const canPaint = (name: string) => !/^(eye|tongue)/.test(name);
const paintable = ['head',...FACE_BONES.filter(canPaint)];
function fields(obj: unknown, allowed: readonly string[], at: string) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error(at + ' must be an object');
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) throw Error('Unknown ' + at + '.' + k);
}
function bounds(v: unknown, min: number, max: number, at: string) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)
    throw Error(at + ' must be finite in [' + min + ', ' + max + ']');
}
function validatePose(pose: FacePose) {
  fields(pose, FACE_KEYS, 'facePose');
  for (const key of Object.keys(pose) as FaceKey[]) bounds(pose[key], faceMin(key), 1, 'facePose.' + key);
}
const meshPattern='^[1-9][0-9]{0,8}-[a-f0-9]{8}$', indexPattern='^(0|[1-9][0-9]{0,8})$';
function validateWeights(weights: Weights<VertexWeights|null>, patch: boolean) {
  fields(weights,['meshId','vertices'],'faceWeights');
  const {meshId,vertices}=weights;
  if (typeof meshId!=='string' || !new RegExp(meshPattern).test(meshId)) throw Error('Invalid faceWeights.meshId');
  if (!vertices || typeof vertices!=='object' || Array.isArray(vertices)) throw Error('Expected faceWeights.vertices');
  const count=parseInt(meshId,10);
  for (const [idx,row] of Object.entries(vertices)) {
    if (!new RegExp(indexPattern).test(idx) || Number(idx)>=count) throw Error('Invalid face vertex '+idx);
    if (patch && row===null) continue;
    fields(row,paintable,'faceWeights.vertices.'+idx);
    const values=Object.values(row!);
    if (values.length>4 || values.some(v=>!Number.isFinite(v)||v<=0||v>1) ||
        Math.abs(values.reduce((a,b)=>a+b,0)-1)>1e-6) throw Error('Expected 1 to 4 positive weights summing to one at '+idx);
  }
}
function mergeWeights(prior: FaceState['weights'], patch: FaceCommand['faceWeights']): FaceState['weights'] {
  if (patch===null || prior===undefined && patch===undefined) return;
  if (patch!==undefined) validateWeights(patch,true);
  if (patch && prior && patch.meshId!==prior.meshId) throw Error('Clear faceWeights before switching meshes');
  const vertices:Record<string,VertexWeights>={};
  for (const [i,row] of Object.entries({...prior?.vertices,...patch?.vertices})) if(row) vertices[i]={...row};
  if (Object.keys(vertices).length) return {meshId:(patch??prior!).meshId,vertices};
}
function validateBones(input: ByBone<BoneMotion | BoneFit | null>, fit: boolean, patch: boolean) {
  const at = fit ? 'faceFit' : 'faceBones';
  const limits: Record<string, number> = fit ? fitting : motion;
  fields(input, FACE_BONES, at);
  for (const [name, v] of Object.entries(input)) {
    if (patch && v === null) continue;
    const path = at + '.' + name;
    fields(v, Object.keys(limits), path);
    for (const [k,n] of Object.entries(v!)) {
      if (slot(k) && !canPaint(name)) throw Error(path + ' uses a separate mesh');
      bounds(n,lower(k,limits[k]),limits[k],path + '.' + k);
    }
  }
}
function mergeBones<T extends Record<string,number>>(base: ByBone<T> = {}, patch: ByBone<T|null> = {}) {
  const out: ByBone<T> = {};
  for (const name of FACE_BONES) {
    if (patch[name] === null || !base[name] && !patch[name]) continue;
    const values = {...base[name], ...patch[name]};
    for (const k of Object.keys(values)) if (values[k] === slot(k)) delete values[k];
    if (Object.keys(values).length) out[name] = values;
  }
  return out;
}
function orderLinks(links: FaceLink[]) {
  if (!Array.isArray(links)) throw Error('faceLinks must be an array');
  const incoming = new Map<FaceKey,FaceLink[]>(FACE_KEYS.map(k => [k,[]]));
  for (const e of links) {
    fields(e,['from','to','gain'],'faceLinks');
    if (!incoming.has(e.from) || !incoming.has(e.to)) throw Error('Unknown faceLinks endpoint');
    bounds(e.gain,-4,4,'faceLinks.gain');
    if (incoming.get(e.to)!.some(l => l.from === e.from)) throw Error('Duplicate face link');
    incoming.get(e.to)!.push(e);
  }
  const order: FaceKey[] = [], stack = new Set<FaceKey>();
  function visit(k: FaceKey) {
    if (order.includes(k)) return;
    if (stack.has(k)) throw Error('Cyclic faceLinks at ' + k);
    stack.add(k);
    for (const e of incoming.get(k)!) visit(e.from);
    stack.delete(k);
    order.push(k);
  }
  FACE_KEYS.forEach(visit);
  return {incoming,order};
}
function options(linked: boolean|undefined, locks: FaceKey[], links?: FaceLink[]) {
  if (linked !== undefined && typeof linked !== 'boolean') throw Error('faceLinked must be boolean or null');
  if (!Array.isArray(locks) || locks.some(k => !FACE_KEYS.includes(k))) throw Error('Invalid faceLocks');
  return orderLinks(links === undefined ? DEFAULT_FACE_LINKS : links);
}
export function validateFace(face: FaceState) {
  fields(face,['pose','linked','links','locks','bones','fit','weights'],'state.face');
  if (face.pose !== undefined) validatePose(face.pose);
  if (face.bones !== undefined) validateBones(face.bones,false,false);
  if (face.fit !== undefined) validateBones(face.fit,true,false);
  if (face.weights !== undefined) validateWeights(face.weights,false);
  options(face.linked,face.locks === undefined ? [] : face.locks,face.links);
}
type FaceChange = {key: FaceKey; before: number; after: number; via:'set'|'link'; from?:FaceKey[]; requested?:number};
export function editFace(previous: FaceState = {}, command: FaceCommand, global: boolean) {
  const {facePose: patch = {}, faceLinked = previous.linked, faceLinks = previous.links,
    faceLocks = previous.locks ?? [], faceBones = {}, faceFit = {}} = command;
  const linked = faceLinked ?? global, links = faceLinks ?? undefined;
  validatePose(patch);
  validateBones(faceBones,false,true);
  validateBones(faceFit,true,true);
  const {incoming,order} = options(faceLinked ?? undefined,faceLocks,links);
  const before = previous.pose ?? {}, pose: FacePose = {};
  const changes: FaceChange[] = [], blocked: FaceKey[] = [];
  for (const key of order) {
    const old = before[key] ?? 0, explicit = Object.hasOwn(patch,key);
    const sources = linked && !explicit ? incoming.get(key)!.filter(e => e.gain &&
      (pose[e.from] ?? 0) !== (before[e.from] ?? 0)) : [];
    const target = explicit ? patch[key]! : sources.reduce((n,e) =>
      n + e.gain * ((pose[e.from] ?? 0) - (before[e.from] ?? 0)),old);
    let value = Math.max(faceMin(key),Math.min(1,target));
    if (old !== value && faceLocks.includes(key)) {
      if (explicit) throw Error('Locked face control ' + key);
      blocked.push(key);
      value = old;
    }
    if (value) pose[key] = value;
    if (old !== value) changes.push({key,before:old,after:value,via:explicit?'set':'link',
      ...(explicit ? {} : {from:sources.map(e => e.from)}),...(target === value ? {} : {requested:target})});
  }
  const bones = mergeBones(previous.bones,faceBones), fit = mergeBones(previous.fit,faceFit);
  const face: FaceState = {};
  if (Object.keys(pose).length) face.pose = pose;
  if (faceLinked != null) face.linked = faceLinked;
  if (links) face.links = links.map(e => ({...e}));
  if (faceLocks.length) face.locks = [...new Set(faceLocks)];
  if (Object.keys(bones).length) face.bones = bones;
  if (Object.keys(fit).length) face.fit = fit;
  const weights=mergeWeights(previous.weights,command.faceWeights);
  if (weights) face.weights=weights;
  return {face,linked,changes,blocked};
}

const number = (minimum: number, maximum: number) => ({type:'number', minimum, maximum});
const endpoint = {type:'string',enum:FACE_KEYS};
function byBone(limits: Record<string,number>) {
  return {type:'object',propertyNames:{enum:FACE_BONES},additionalProperties:{anyOf:[{type:'null'},
    {type:'object',additionalProperties:false,properties:Object.fromEntries(
      Object.entries(limits).map(([key,max]) => [key,number(lower(key,max),max)]))}]}};
}
export const faceProperties = {
  facePose:{type:'object',additionalProperties:false,
    properties:Object.fromEntries(FACE_KEYS.map(k => [k,number(faceMin(k),1)]))},
  faceLinked:{type:['boolean','null'],description:'null follows linked. No retroactive propagation.'},
  faceLinks:{type:['array','null'],description:'Replace links. [] disables, null restores defaults.',
    items:{type:'object',additionalProperties:false,required:['from','to','gain'],
      properties:{from:endpoint,to:endpoint,gain:number(-4,4)}}},
  faceLocks:{type:'array',items:endpoint},
  faceBones:byBone(motion),faceFit:byBone(fitting),
  faceWeights:{anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['meshId','vertices'],
    properties:{meshId:{type:'string',pattern:meshPattern},vertices:{type:'object',propertyNames:{pattern:indexPattern},
      additionalProperties:{anyOf:[{type:'null'},{type:'object',minProperties:1,maxProperties:4,
        propertyNames:{enum:paintable},additionalProperties:{type:'number',exclusiveMinimum:0,maximum:1}}]}}}}]},
};
export function describeFace() {
  return {channels: FACE_KEYS.slice(), signed: FACE_KEYS.filter(k => faceMin(k)<0), bones: FACE_BONES.slice(),
    defaults: DEFAULT_FACE_LINKS.map(e => ({...e})), space:'head local mm, +X left, +Y up, +Z forward',
    pose:'Absolute [0,1], signed [-1,1]. Zero clears. faceLinked overrides linked. Explicit channels win.',
    links:'Delta propagation. faceLinks replaces defaults. null restores defaults. faceLocks freezes named channels.',
    faceBones:'Per joint additive offsets in mm and local XYZ rotations in degrees. null clears a joint.',
    faceFit:'Rest offsets in mm. radius and strength scale skin support except for eyes and tongue. null clears a joint.',
    faceWeights:'Use meshId from op face and vertices keyed by index. Up to four named weights summing to one. null restores auto.',
    motionLimits: {...motion},fitLimits: {...fitting},minRadius:.25,
    rest:'set.jawOpen and set.blink shape the rest mesh. facePose uses the remaining range.'};
}
