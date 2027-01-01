import {readFileSync} from 'node:fs';
import {FEMALE_90_60_90_PARAMS, readRecipe, validateAnatomyParams} from '../../src/anatomyRecipe.ts';

export function previewInput(args, fallback = {}) {
  const option = name => {
    const matches = args.filter(a => a === name || a.startsWith(name + '='));
    if (!matches.length) return;
    if (matches.length > 1 || !matches[0].slice(name.length + 1)) throw Error('Expected one ' + name + '=value');
    return matches[0].slice(name.length + 1);
  };
  const file = option('--recipe'), sizes = option('--girths'), volume = option('--breast-volume');
  const preset = args.includes('--906090'), male = args.includes('male'), female = args.includes('female');
  const longer = args.includes('--longer-femur'), more = args.includes('--more-fat');
  if (file) {
    if (preset || sizes || male || female || longer || more || volume) {
      throw Error('Do not mix --recipe with legacy body flags');
    }
    const raw = readFileSync(file === '-' ? 0 : file);
    const json = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(raw));
    if (json?.set !== undefined) throw Error('Apply set with recipe.mjs before exporting');
    const state = json?.state ?? json;
    readRecipe(state);
    return state;
  }
  if (male && (female || preset) || preset && sizes) throw Error('Conflicting body flags');
  const p = preset ? {...FEMALE_90_60_90_PARAMS} : male || female || sizes ? {sexProfile:female?'female':'male'}
    : {...fallback};
  if (sizes) {
    const values = sizes.split(',');
    if (values.length !== 3 || values.some(v => !v.trim())) throw Error('Expected --girths=chest,waist,hip in mm');
    [p.chestCircumferenceMm,p.waistCircumferenceMm,p.hipCircumferenceMm] = values.map(Number);
  }
  if (longer) p.femurLength = 1;
  if (more) p.adiposity = 1;
  if (volume) p.breastVolumeMl = Number(volume);
  return validateAnatomyParams(p);
}
