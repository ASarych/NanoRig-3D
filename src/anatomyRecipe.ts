// Shared JSON contract. This module has no renderer, filesystem or geometry dependencies.
import {describeFace, editFace, faceProperties, FACE_COMMANDS, validateFace,
  type FaceCommand, type FaceState} from './facePose.ts';
export const VERSION = 'NanoRig.Anatomy.1' as const;
export type SexProfile = 'male' | 'female';

// Execution choice, deliberately outside the versioned anatomical state.
export const ANATOMY_MODES = ['detailed', 'implicit-outer'] as const;
export type AnatomyMode = typeof ANATOMY_MODES[number];
export const DEFAULT_ANATOMY_MODE: AnatomyMode = 'detailed';
export function anatomyMode(mode: AnatomyMode = DEFAULT_ANATOMY_MODE): AnatomyMode {
  if (!ANATOMY_MODES.includes(mode)) throw Error('mode must be detailed or implicit-outer');
  return mode;
}
const operations = ['describe', 'edit', 'inspect', 'face', 'plan', 'export'] as const;

export const AXES = ['femurLength', 'humerusLength', 'pelvicBreadth', 'breadth', 'vault', 'length'] as const;
const muscle = [
  'armDevelopment', 'bicepsDevelopment', 'tricepsDevelopment', 'shoulderDevelopment', 'chestDevelopment',
  'abdominalDevelopment', 'backDevelopment', 'glutealDevelopment', 'thighDevelopment', 'calfDevelopment',
] as const;
const fat = [
  'armAdiposity', 'chestAdiposity', 'abdominalAdiposity', 'backAdiposity',
  'glutealAdiposity', 'thighAdiposity', 'calfAdiposity',
] as const;
const shapes = ['shoulderBreadthControl', 'hipBreadthControl'] as const;
const structure = [
  ...AXES, 'parietal', 'ridge', 'asymmetry', 'jaw', 'jawSpan', 'ramus', 'jawDepth', 'brow', 'occiput',
  'temple', 'age', 'midface', 'nose', 'cheek', 'acetabularVersion', 'acetabularInclination',
  'spineReference', 'ribAge', 'ribWeight', 'costalArchAttachment',
] as const;
export const ANATOMY_MORPH_KEYS = [
  ...structure, ...shapes, 'adiposity', 'muscleMass', ...muscle, ...fat,
] as const;
export type AnatomyMorphKey = typeof ANATOMY_MORPH_KEYS[number];
const unit = ['blink', 'jawOpen', 'muscleDevelopment'] as const;
const physical = {
  chestCircumferenceMm: [500, 1500], waistCircumferenceMm: [500, 1500], hipCircumferenceMm: [500, 1500],
  bodyStatureMm: [1350, 2000], bodyWeightKg: [35, 180], bodyAgeYears: [18, 83],
  breastVolumeMl: [148, 500], breastProjectionMm: [20, 60], areolaDiameterMm: [10, 60],
  nippleDiameterMm: [2, 20], nippleProjectionMm: [.1, 20],
} as const;
const identity = ['sexProfile', 'bodyWeightKg', 'bodyAgeYears', 'bodyStatureMm', ...shapes] as const;
type Numeric = AnatomyMorphKey | typeof unit[number] | keyof typeof physical;
export type AnatomyParams = {sexProfile: SexProfile} & Record<Numeric, number>;
type EditKey = Exclude<Numeric, typeof identity[number]>;
type Edits = Partial<Record<EditKey, number>>;
type Axis = typeof AXES[number];
type Local = typeof muscle[number] | typeof fat[number];
type Link = {from: Local; to: Local; gain: number};
type Lock = EditKey | 'skeleton';
const has = (list: readonly string[], key: string) => list.includes(key);
const keys = <T extends object>(obj: T) => Object.keys(obj) as (keyof T & string)[];
const numeric = [...ANATOMY_MORPH_KEYS, ...unit, ...keys(physical)];
const fields = ['sexProfile', ...numeric];
const editable = numeric.filter((key): key is EditKey => !has(identity, key));
export const DEFAULT_ANATOMY_PARAMS: AnatomyParams = {
  sexProfile: 'male', ...Object.fromEntries(numeric.map(key => [key, 0])) as Record<Numeric, number>,
};
export const FEMALE_90_60_90_PARAMS: Partial<AnatomyParams> = {
  sexProfile: 'female', chestCircumferenceMm: 900, waistCircumferenceMm: 600, hipCircumferenceMm: 900,
  breastProjectionMm: 40, shoulderBreadthControl: -1, hipBreadthControl: 1, glutealDevelopment: .75,
};

// Editing defaults operate in normalized units. They do not imply physiological causality.
const defaultLinks: Link[] = [
  {from: 'bicepsDevelopment', to: 'tricepsDevelopment', gain: 1},
  {from: 'abdominalAdiposity', to: 'thighAdiposity', gain: 1},
];
export interface AnatomyRecipe {
  face?: FaceState;
  version: typeof VERSION;
  reference: Partial<AnatomyParams>;
  seed?: number;
  edits: Edits;
  linked: boolean;
  locks: Lock[];
  links: Link[];
  // Coordinates that feed population regressions. Store only departures from the current axes.
  followers: Partial<Record<Axis, number>>;
}
export interface AnatomyCommand extends FaceCommand {
  mode?: AnatomyMode;
  reference?: Partial<AnatomyParams>;
  seed?: number;
  state?: AnatomyRecipe;
  set?: Edits;
  linked?: boolean;
  locks?: Lock[];
  links?: Link[];
}
export type AnatomyChange = {
  key: EditKey; before: number; after: number; via: 'set' | 'link'; from?: Local[]; requested?: number;
};
const local = [...muscle, ...fat];
const options = ['linked', 'locks', 'links'];
const settings = ['reference', 'seed', ...options];
const members = ['version', ...settings, 'edits', 'followers', 'face'];
const commands = ['state', 'set', 'mode', ...settings, ...FACE_COMMANDS];
const range = (key: Numeric): readonly [number, number] =>
  Object.hasOwn(physical, key) ? physical[key as keyof typeof physical] : has(unit, key) ? [0, 1] : [-1, 1];

function check(obj: unknown, allowed: readonly string[], path: string) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error(path + ' must be an object');
  for (const key of Object.keys(obj)) {
    if (!has(allowed, key)) {
      if (path === 'set' && has(identity, key)) throw Error(key + ' belongs to reference. Create a new reference');
      throw Error('Unknown ' + path + '.' + key);
    }
  }
}
export function validateAnatomyParams(input: Partial<AnatomyParams> = {}): AnatomyParams {
  check(input, fields, 'params');
  const p = {...DEFAULT_ANATOMY_PARAMS, ...input};
  if (p.sexProfile !== 'male' && p.sexProfile !== 'female') throw Error('Invalid sexProfile');
  for (const key of numeric) {
    const v = p[key], [lo, hi] = range(key);
    if (!Number.isFinite(v) || (v !== 0 && (v < lo || v > hi))) {
      throw Error(key + ' must be finite in [' + lo + ', ' + hi + ']' + (lo > 0 ? ' or 0 (auto)' : ''));
    }
  }
  const areola = p.areolaDiameterMm || (p.sexProfile === 'female' ? 40 : 24.7);
  const nipple = p.nippleDiameterMm || (p.sexProfile === 'female' ? 13 : 5);
  if (nipple >= areola) throw Error('Physical nipple diameter must be smaller than areola diameter');
  return p;
}

function linkOrder(links: Link[]) {
  if (!Array.isArray(links)) throw Error('links must be an array');
  const incoming = new Map<Local, Link[]>(local.map(key => [key, []]));
  for (const link of links) {
    check(link, ['from', 'to', 'gain'], 'link');
    const {from, to, gain} = link;
    if (!incoming.has(from) || !incoming.has(to) || has(muscle, from) !== has(muscle, to)) {
      throw Error('Links require local controls in the same tissue family');
    }
    if (!Number.isFinite(gain)) throw Error('link.gain must be finite');
    if (incoming.get(to)!.some(l => l.from === from)) throw Error('Duplicate link ' + from + ' -> ' + to);
    incoming.get(to)!.push(link);
  }
  const order: Local[] = [], visiting = new Set<Local>();
  function visit(key: Local) {
    if (order.includes(key)) return;
    if (visiting.has(key)) throw Error('Cyclic links at ' + key);
    visiting.add(key);
    for (const {from} of incoming.get(key)!) visit(from);
    visiting.delete(key);
    order.push(key);
  }
  for (const key of local) visit(key);
  return {order, incoming};
}

function validateOptions(s: Pick<AnatomyRecipe, 'linked' | 'locks' | 'links'>) {
  if (typeof s.linked !== 'boolean') throw Error('linked must be boolean');
  if (!Array.isArray(s.locks) || s.locks.some(k => k !== 'skeleton' && !has(editable, k))) {
    throw Error('locks must contain editable keys or skeleton');
  }
  return linkOrder(s.links);
}
function origin(reference: Partial<AnatomyParams>, seed?: number) {
  const base = validateAnatomyParams(reference);
  if (seed !== undefined) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('seed must be a uint32');
    if (!(base.bodyAgeYears || base.bodyWeightKg || base.bodyStatureMm || base.chestCircumferenceMm ||
        base.waistCircumferenceMm || base.hipCircumferenceMm)) {
      throw Error('seed requires at least one body measurement or age in reference');
    }
  }
  return base;
}
export function readRecipe(s: AnatomyRecipe) {
  check(s, members, 'state');
  if (s.version !== VERSION || !Object.hasOwn(s, 'reference')) {
    throw Error('Invalid anatomy recipe version or reference');
  }
  check(s.edits, editable, 'state.edits');
  check(s.followers, AXES, 'state.followers');
  validateOptions(s);
  if (s.face !== undefined) validateFace(s.face);
  const base = origin(s.reference, s.seed);
  const params = validateAnatomyParams({...base, ...s.edits});
  const followers = validateAnatomyParams({...params, ...s.followers});
  return {base, params, followers};
}

export function editAnatomy(command: AnatomyCommand = {}) {
  check(command, commands, 'command');
  const mode = anatomyMode(command.mode);
  const {state: prior, set = {}} = command;
  if (prior !== undefined && (command.reference !== undefined || command.seed !== undefined)) {
    throw Error('Use reference and seed for creation or state for edits');
  }
  check(set, editable, 'set');
  const {reference = {}, seed} = prior === undefined ? command : prior ?? {};
  const {linked = prior?.linked ?? true, locks = prior?.locks ?? [], links = prior?.links ?? defaultLinks} = command;
  const {base, params: before, followers} = prior === undefined
    ? (() => {
        const base = origin(reference, seed);
        return {base, params: base, followers: base};
      })()
    : readRecipe(prior);
  const {order, incoming} = validateOptions({linked, locks, links});
  const locked = (k: EditKey) => locks.includes(k) || (locks.includes('skeleton') && has(structure, k));
  const params = validateAnatomyParams({...before, ...set});
  const changes: AnatomyChange[] = [], blocked: Local[] = [];
  for (const key of keys(set)) {
    if (before[key] === params[key]) continue;
    if (locked(key)) throw Error('Locked control ' + key);
    changes.push({key, before: before[key], after: params[key], via: 'set'});
  }
  if (linked) for (const key of order) {
    if (Object.hasOwn(set, key)) continue;
    const sources = incoming.get(key)!.filter(e => params[e.from] !== before[e.from] && e.gain !== 0);
    if (!sources.length) continue;
    const requested = sources.reduce((n, e) => n + e.gain * (params[e.from] - before[e.from]), before[key]);
    if (!Number.isFinite(requested)) throw Error('Non-finite link result at ' + key);
    if (requested === before[key]) continue;
    if (locked(key)) {
      blocked.push(key);
      continue;
    }
    params[key] = Math.max(-1, Math.min(1, requested));
    changes.push({key, before: before[key], after: params[key], via: 'link', from: sources.map(e => e.from),
      ...(params[key] === requested ? {} : {requested})});
  }
  const state: AnatomyRecipe = {
    version: VERSION, reference: {...reference}, ...(seed === undefined ? {} : {seed}),
    edits: {}, linked, locks: [...new Set(locks)], links: links.map(e => ({...e})), followers: {},
  };
  for (const key of editable) if (params[key] !== base[key]) state.edits[key] = params[key];
  const bounded: Axis[] = [];
  for (const key of AXES) {
    const q = followers[key] === before[key] && linked ? params[key]
      : followers[key] + (linked ? params[key] - before[key] : 0);
    const value = Math.max(-1, Math.min(1, q));
    if (value !== q) bounded.push(key);
    if (value !== params[key]) state.followers[key] = value;
  }
  const warnings: string[] = [];
  if (params.sexProfile === 'female' && params.muscleDevelopment) {
    warnings.push('muscleDevelopment uses a male cohort. Use muscleMass or regional controls for this reference.');
  }
  for (const key of ['bicepsDevelopment','tricepsDevelopment'] as const) {
    const group = params.armDevelopment + params[key];
    const level = Math.max(-1, Math.min(1, group)) + (params.sexProfile === 'male' ? params.muscleDevelopment : 0);
    if (Math.abs(group) > 1 || Math.abs(level) > 1) warnings.push(key + ' reaches a combined development limit');
  }
  const face = editFace(prior?.face,command,linked);
  if (Object.keys(face.face).length) state.face = face.face;
  return {state, mode, changes, blocked, bounded, warnings, faceLinked: face.linked,
    faceChanges:face.changes, faceBlocked:face.blocked};
}

export function describeAnatomy() {
  return {
    version: VERSION, operations, modes: ANATOMY_MODES, defaultMode: DEFAULT_ANATOMY_MODE,
    commands, referenceOnly: identity, face:describeFace(),
    editable, skeleton: structure, axes: AXES,
    usage: {
      create: 'reference fixes the starting profile. Optional seed (uint32) draws remaining conditional measures.',
      edit: 'Pass state from the last result and absolute set values. Do not reapply effective solver parameters.',
      linked: 'true propagates deltas along links and axes. false holds follower coordinates at their current values.',
      locks: 'Replace with an array of editable keys or skeleton. Locks refer to controls, not final surface points.',
      groups: 'Whole-body and group controls retain their scope. Use local controls to isolate a tissue.',
      measures: 'Mm = millimetres, Kg = kg, Ml = mL. Zero selects auto. Edited girths are surface goals.',
      inspect: 'Requires the solver. Produces targets without building a surface.',
      face: 'Explicit head-only build. Returns fitted joints, meshId and up to 128 requested vertices, or representative weights.',
      mode: 'Per request. detailed includes internal layers. implicit-outer uses I19 for the exterior. Both use the same state.',
      plan: 'Validate a prospective export without geometry or file I/O. The chosen mode does not change state.',
      export: 'Use a new .glb outputPath for a skinned head only. Other paths build a full JSON preview in the selected mode.',
    },
    domains: {sexProfile: ['male', 'female'], signed: ANATOMY_MORPH_KEYS, unsigned: unit,
      signedRange: [-1,1], unsignedRange: [0,1], zeroOrRange: physical},
    links: {muscle, fat, defaults: defaultLinks.map(e => ({...e})), law: 'delta(to) = gain * delta(from)'},
    preset: {...FEMALE_90_60_90_PARAMS},
    examples: [
      {reference: {sexProfile: 'male', bodyStatureMm: 1750, bodyWeightKg: 75, bodyAgeYears: 32},
        set: {bicepsDevelopment: .4, abdominalAdiposity: -.2}},
      {linked: false, set: {bicepsDevelopment: .7}},
      {facePose:{smileLeft:.7,smileRight:.3,blinkRight:.15},faceLinked:true},
      {faceLinked:false,facePose:{cheekRaiseLeft:0},faceBones:{cornerLeft:{dyMm:1}}},
      {op: 'plan', mode: 'implicit-outer'},
    ],
  };
}

// Also used by the CLI. Full state is explicit, so separate agents cannot overwrite one another.
export type AnatomyRequest = AnatomyCommand & {op?: typeof operations[number]; outputPath?: string; vertices?:number[]};
export type AnatomyExporter = (state: AnatomyRecipe, mode: AnatomyMode, outputPath: string) =>
  {mode: AnatomyMode; outputPath: string; bytes: number};
export const isFaceGLB = (path: string) => /\.glb$/i.test(path);

export function runAnatomy(request: AnatomyRequest, inspect?: (s: AnatomyRecipe) => unknown,
  write?: AnatomyExporter, face?: (s:AnatomyRecipe,vertices?:number[])=>unknown) {
  check(request, ['op', 'outputPath','vertices', ...commands], 'request');
  const {op = 'edit', outputPath, vertices, ...command} = request;
  if (!operations.includes(op)) throw Error('Unknown operation');
  if (vertices!==undefined && (op!=='face' || !Array.isArray(vertices) || vertices.length>128 ||
      vertices.some(i=>!Number.isSafeInteger(i)||i<0||i>=1e9))) throw Error('vertices requires op face and up to 128 valid indices');
  if (outputPath !== undefined && op !== 'export' && op !== 'plan') {
    throw Error('outputPath is only valid for plan or export');
  }
  if (op === 'describe') {
    if (Object.keys(command).length) throw Error('describe takes no edits');
    return describeAnatomy();
  }
  const result = editAnatomy(command);
  if (op === 'edit') return result;
  if (op === 'face') {
    if (!face) throw Error('face requires the head generator in the patched project');
    return {...result,report:face(result.state,vertices)};
  }
  if (op === 'inspect') {
    if (!inspect) throw Error('inspect needs the NanoRig solver. Run tools/anatomy/recipe.mjs in the patched project');
    return {...result, report: inspect(result.state)};
  }
  if (outputPath !== undefined && (typeof outputPath !== 'string' || !outputPath.trim() || outputPath.includes('\0'))) {
    throw Error('Expected a non-empty outputPath');
  }
  if (op === 'plan') {
    const face = isFaceGLB(outputPath ?? '');
    return {...result, plan: {format: face?'glb':'json', scope:face?'head':'full', facialBones:describeFace().bones.length,
      mode: result.mode, internalLayers: !face && result.mode === 'detailed',
      outputPath: outputPath ?? null, writesFile: false, buildsGeometry: false}};
  }
  if (outputPath === undefined) throw Error('export requires a new outputPath');
  if (!write) throw Error('export requires the NanoRig Node CLI or MCP server');
  return {...result, artifact: write(result.state, result.mode, outputPath)};
}

const numberSpec = (key: Numeric) => {
  const [minimum, maximum] = range(key);
  const bound = {type: 'number', minimum, maximum};
  return minimum > 0 ? {anyOf: [{const: 0}, bound]} : bound;
};
const properties = (names: readonly Numeric[]) => Object.fromEntries(names.map(k => [k, numberSpec(k)]));
const endpoint = {type: 'string', enum: local};
export const anatomyTool = {
  name: 'anatomy_recipe',
  description: 'Create a NanoRig reference or edit an explicit state. Use op describe for controls. ' +
    'Use facePose, faceLinked, faceBones and faceFit for facial controls. ' +
    'Reuse state and choose mode per request. inspect reports targets. face builds the head for skin weights. plan validates only. ' +
    'export writes a NEW file. .glb builds a rigged head, other paths build the full JSON preview.',
  inputSchema: {
    type: 'object', additionalProperties: false,
    properties: {
      op: {type:'string', enum:operations, default:'edit'},
      vertices:{type:'array',maxItems:128,items:{type:'integer',minimum:0,maximum:999999999},description:'op face only'},
      mode: {type:'string', enum:ANATOMY_MODES, default:DEFAULT_ANATOMY_MODE,
        description:'detailed includes internal layers. implicit-outer generates the exterior with I19.'},
      outputPath: {type:'string',minLength:1,description:'New .glb for face only, .json for full body. Optional for plan.'},
      reference: {type:'object', additionalProperties:false,
        properties:{sexProfile:{type:'string',enum:['male','female']}, ...properties(numeric)}},
      seed: {type:'integer',minimum:0,maximum:4294967295},
      state: {type:'object',description:'Returned recipe, mutually exclusive with reference and seed'},
      set: {type:'object',additionalProperties:false,properties:properties(editable)},
      ...faceProperties,
      linked: {type:'boolean'},
      locks: {type:'array',items:{type:'string',enum:['skeleton', ...editable]}},
      links: {type:'array',items:{type:'object',additionalProperties:false,required:['from','to','gain'],
        properties:{from:endpoint,to:endpoint,gain:{type:'number'}}}},
    },
  },
};

// Recalculate a body reference without implicitly resetting or re-propagating the facial controls.
export function commandForReference(state: AnatomyRecipe, reference: Partial<AnatomyParams>): AnatomyCommand {
  const create = {reference, linked: state.linked, locks: state.locks, links: state.links};
  if (!state.face) return create;
  const next=editAnatomy(create).state;
  next.face=editFace(state.face,{},state.linked).face;
  return {state:next};
}

export function commandForPatch(state: AnatomyRecipe, patch: Partial<AnatomyParams>): AnatomyCommand {
  check(patch, fields, 'patch');
  const {params} = readRecipe(state);
  const reset = keys(patch).some(k => has(identity, k) && patch[k] !== params[k]);
  if (reset) {
    if (state.locks.includes('skeleton')) throw Error('Locked control skeleton');
    const reference = {...params, ...patch};
    for (const k of state.locks) {
      if (k !== 'skeleton' && params[k] !== reference[k]) throw Error('Locked control ' + k);
    }
    return commandForReference(state,reference);
  }
  const set: Edits = {};
  for (const key of editable) if (Object.hasOwn(patch, key)) set[key] = patch[key];
  return {state, set};
}

export function sameAnatomy(a: AnatomyRecipe, b: AnatomyRecipe) {
  const shape = ({reference, seed, edits, followers}: AnatomyRecipe) => [reference, seed, edits, followers];
  return JSON.stringify(shape(a)) === JSON.stringify(shape(b));
}
