// Fuchs et al., Med Sci Sports Exerc 2026, DOI
// 10.1249/MSS.0000000000004011, Table 4, CC BY 4.0.
// Adult male natural competitive vs active controls, n=15/group.
// Single-side mean group volumes (ml): preserve distinct group ratios.
export const NATURAL_DEVELOPMENT_SOURCE={
 quadriceps:[2364,3069],hamstrings:[903,1184],adductors:[1189,1511],
 pectoralis:[458,832],latissimusTeres:[492,899],erector:[782,979],
 trapezius:[275,383],deltoid:[514,747],biceps:[269,442],triceps:[538,896]
} as const;
type Group=keyof typeof NATURAL_DEVELOPMENT_SOURCE;
const groups:Record<string,Group>={
 'Rectus femoris':'quadriceps','Vastus lateralis':'quadriceps','Vastus intermedius':'quadriceps','Vastus medialis':'quadriceps',
 'Biceps femoris long head':'hamstrings','Biceps femoris short head':'hamstrings','Semimembranosus':'hamstrings','Semitendinosus':'hamstrings',
 'Adductor magnus':'adductors','Adductor longus':'adductors','Adductor brevis':'adductors',
 'Pectoralis major':'pectoralis','Latissimus dorsi':'latissimusTeres','Teres major':'latissimusTeres','Erector spinae':'erector',
 'Trapezius':'trapezius','Deltoid':'deltoid','Biceps brachii':'biceps','Triceps brachii':'triceps'
};
/** A phenotype coordinate interpolating the measured cohort volume
 * ratios. Not training duration, an individual hypertrophy forecast,
 * a female bodybuilding extrapolation, or a bone/fat/organ change. */
export function developmentMultiplier(sex:'male'|'female',level:number,name:string){
 const group=groups[name];if(sex!=='male'||!group||!(level>0))return {factor:1,group,supported:sex==='male'&&!!group};
 const [control,natural]=NATURAL_DEVELOPMENT_SOURCE[group],factor=1+Math.min(1,level)*(natural/control-1);
 return {factor,group,supported:true};
}

// Independent local phenotype coordinates. Positive female gluteal
// development is calibrated separately from the adult male natural
// cohort; all other sex/region combinations without a trained cohort
// use the measured conditional normal-volume residual, not an invented
// universal hypertrophy ratio.
export type RegionalMuscleGroup='gluteal'|'shoulders'|'arms'|'chest'|'back'|'thighs'|'calves'|'abdomen';
export type RegionalMuscleControls={glutealDevelopment:number;shoulderDevelopment:number;armDevelopment:number;chestDevelopment:number;backDevelopment:number;thighDevelopment:number;calfDevelopment:number;abdominalDevelopment:number;muscleDevelopment:number;bicepsDevelopment?:number;tricepsDevelopment?:number};
const localKey:Record<RegionalMuscleGroup,keyof RegionalMuscleControls>={gluteal:'glutealDevelopment',shoulders:'shoulderDevelopment',arms:'armDevelopment',chest:'chestDevelopment',back:'backDevelopment',thighs:'thighDevelopment',calves:'calfDevelopment',abdomen:'abdominalDevelopment'};
const gluteNames=['Gluteus maximus','Gluteus medius','Gluteus minimus'] as const;
export function regionalMuscleGroup(name:string):RegionalMuscleGroup|undefined{
 if(gluteNames.some(v=>v===name))return 'gluteal';
 if(/Deltoid|Supraspinatus|Infraspinatus|^Teres |Subscapularis/i.test(name))return 'shoulders';
 if(/Gastrocnemius|Soleus|Tibialis|Fibularis|Peroneus|Popliteus|Flexor hallucis|Extensor hallucis|Flexor digitorum longus|Phalangeal extensors/i.test(name))return 'calves';
 if(/Biceps brachii|Triceps brachii|Brachialis|Brachioradialis|Pronator|Supinator|Carpi|Digitorum|Pollicis|Palmaris|Anconeus|Digit extensors|Deep forearm extensors/i.test(name))return 'arms';
 if(/Pectoralis|Serratus anterior/i.test(name))return 'chest';
 if(/Latissimus|Erector|Multifidus|Trapezius|Rhomboid|Levator scapulae/i.test(name))return 'back';
 if(/Rectus abdominis|Oblique|Transversus abdominis|Quadratus lumborum|Psoas|Iliacus/i.test(name))return 'abdomen';
 if(/Rectus femoris|Vastus|Adductor|Gracilis|Biceps femoris|Semimembranosus|Semitendinosus|Sartorius|Tensor fasciae latae|Piriformis|Obturator|Gemellus|Gemelli|Pectineus|Quadratus femoris/i.test(name))return 'thighs';
 return undefined;
}
// Belzunce 2022, 20 healthy women Table 2, cm3 / Boer LBM kg.
// Belzunce 2023, 45 women recreational cyclists Table 2, cm3 / total
// body mass kg. Distinct denominators retained. Active upper quartile
// is a measured phenotype boundary, not a bodybuilding maximum.
// Miller et al. MSSE 2022 Table 2, DOI 10.1249/MSS.0000000000002999.
// Female MRI unilateral GMax / total body mass: subelite n17
// 14.17±1.83, elite n5 17.19±1.05 mL/kg. Small athletic
// cohort, not an isolated-exercise gain or a physiological maximum.
export const FEMALE_GMAX_SPRINT_REFERENCE={subelite:[14.17,1.83,17],elite:[17.19,1.05,5]} as const;
export const FEMALE_HIP_VOLUME_REFERENCE={
 'Gluteus maximus':{healthy:[11.0,12.8,13.8],healthySD:1.9,active:[9.5,10.2,10.9]},
 'Gluteus medius':{healthy:[5.3,5.8,6.4],healthySD:.8,active:[4.6,4.9,5.3]},
 'Gluteus minimus':{healthy:[1.4,1.5,1.6],healthySD:.1,active:[1.3,1.4,1.5]},
 'Tensor fasciae latae':{healthy:[.6,.8,.9],healthySD:.2,active:null}
} as const;
export interface RegionalVolumeReceipt {region?:RegionalMuscleGroup;control:number;effective:number;neutralMl:number;targetMl:number;lowerMl:number;upperMl:number;source:string;boneRelativeFactor:number;massKg?:number;boerLeanKg?:number;massIsPrior?:boolean;statisticalBoundary:boolean;warning?:string;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function regionalVolumeTarget(args:{sex:'male'|'female';params:RegionalMuscleControls;name:string;baseMl:number;conditionalSDMl:number;minimumMl:number;normalResidual:number;skeletonFactor:number;massKg:number;statureMm:number;massIsPrior:boolean}):RegionalVolumeReceipt{
 const {sex,params,name,baseMl,conditionalSDMl,minimumMl,normalResidual,skeletonFactor,massKg,statureMm,massIsPrior}=args,
  region=regionalMuscleGroup(name), group=groups[name],
  single=group==='biceps'?params.bicepsDevelopment:group==='triceps'?params.tricepsDevelopment:0,
  local=clamp((region?params[localKey[region]]??0:0)+(single??0),-1,1);
 const hip=FEMALE_HIP_VOLUME_REFERENCE[name as keyof typeof FEMALE_HIP_VOLUME_REFERENCE];
 if(sex==='female'&&hip){
  const lbm=Math.max(1,.252*massKg+.473*(statureMm/10)-48.3),scale=Math.max(.01,skeletonFactor),lower=hip.healthy[0]*lbm*scale,healthyUpper=hip.healthy[2]*lbm*scale,
   neutral=clamp((hip.healthy[1]+normalResidual*hip.healthySD)*lbm*scale,lower,healthyUpper),active=Math.max(healthyUpper,hip.active?hip.active[2]*massKg*scale:healthyUpper,neutral),
   sprint=name==='Gluteus maximus',sport=sprint?Math.max(active,FEMALE_GMAX_SPRINT_REFERENCE.subelite[0]*massKg*scale):active,
   upper=sprint?Math.max(sport,FEMALE_GMAX_SPRINT_REFERENCE.elite[0]*massKg*scale):active,
   // Coordinate knots are UI design, values are independent measured
   // phenotype anchors. Other gluteal heads saturate at active data,
   // since MRI did not find larger GMed/GMin in elite vs subelite.
   target=local<0?neutral+(-local)*(lower-neutral):local<=.5?neutral+2*local*(active-neutral):local<=.75?active+4*(local-.5)*(sport-active):sport+4*(local-.75)*(upper-sport);
  return {region,control:local,effective:local,neutralMl:neutral,targetMl:target,lowerMl:lower,upperMl:upper,source:'Belzunce healthy F20 Boer-LBM normalized MRI; active F45 body-mass normalized MRI upper quartile; independent Riem local bone response'+(sprint?'; Miller female sprint MRI subelite n17 / elite n5 GMax anchors, elite is small-cohort phenotype not maximum':''),boneRelativeFactor:scale,massKg,boerLeanKg:lbm,massIsPrior,statisticalBoundary:true,warning:sprint&&local>.75?'Elite n=5 phenotype reference; not a physiological maximum or an isolated training prediction':undefined};
 }
 const neutral=baseMl,lower=Math.max(minimumMl,neutral-conditionalSDMl),normalUpper=neutral+conditionalSDMl;
 if(sex==='male'&&group){
  const effective=clamp((params.muscleDevelopment??0)+local,0,1),d=developmentMultiplier(sex,effective,name),negative=clamp((params.muscleDevelopment??0)+local,-1,0),upper=neutral*NATURAL_DEVELOPMENT_SOURCE[group][1]/NATURAL_DEVELOPMENT_SOURCE[group][0],
   target=negative<0?neutral+(-negative)*(lower-neutral):neutral*d.factor;
  return {region,control:local,effective,neutralMl:neutral,targetMl:target,lowerMl:lower,upperMl:upper,source:'Fuchs adult male natural MRI group contrast (bounded local/global coordinate)',boneRelativeFactor:skeletonFactor,statisticalBoundary:true};
 }
 const target=local>=0?neutral+local*(normalUpper-neutral):neutral+(-local)*(lower-neutral);
 return {region,control:local,effective:local,neutralMl:neutral,targetMl:target,lowerMl:lower,upperMl:normalUpper,source:'Riem/DTI conditional measured normal residual; no trained-cohort extrapolation',boneRelativeFactor:skeletonFactor,statisticalBoundary:true};
}
