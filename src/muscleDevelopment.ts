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
