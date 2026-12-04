import {AppState,Subject,GradeWeighting,EvalCriterion,Competency} from '../types';
export const equalWeighting:GradeWeighting={mode:'equal'};
export const weightingLabels:Record<GradeWeighting['mode'],string>={equal:'Tot a parts iguals',criteria:'CA ponderats · CE a parts iguals',weighted:'Tot per pesos',custom:'Pesos personalitzats'};
export function weightingOwner(state:AppState,subject:Subject){return state.subjects.find(s=>s.id===subject.parentId)||subject;}
export function periodWeighting(state:AppState,subject:Subject,period:string):GradeWeighting{return weightingOwner(state,subject).periodWeighting?.[period]||equalWeighting;}
// Manual grades without evidence remain usable with one relative unit. Explicit
// custom zero still excludes them. No synthetic evidence is added to activities.
export function hierarchyWeights(config:GradeWeighting,criteria:EvalCriterion[],competencies:Competency[],evidence:Record<string,number>,manualCA:ReadonlySet<string>=new Set(),manualCE:ReadonlySet<string>=new Set()){
 const effective=Object.fromEntries(criteria.map(c=>[c.id,evidence[c.id]|| (manualCA.has(c.id)?1:0)]));
 const ca=Object.fromEntries(criteria.map(c=>[c.id,config.mode==='equal'?1:config.mode==='custom'?(config.criteria?.[c.id]??1):effective[c.id]]));
 const ce=Object.fromEntries(competencies.map(c=>[c.id,config.mode==='custom'?(config.competencies?.[c.id]??1):config.mode==='weighted'?(criteria.filter(x=>x.competencyId===c.id).reduce((n,x)=>n+effective[x.id],0)||(manualCE.has(c.id)?1:0)):1]));
 return {ca,ce};
}
