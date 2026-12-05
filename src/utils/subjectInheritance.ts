import {AppState,Subject} from '../types';
const fields=['evaluationType','compSettings','numericItems'] as const;
/** Only live subjects are projected; closed snapshots are never traversed. */
export function inheritSubject(subjects:Subject[],subject:Subject):Subject {
 const parent=subjects.find(s=>s.id===subject.parentId);
 if(!parent||parent.id===subject.id||subject.isGeneral)return subject;
 const values={evaluationType:parent.evaluationType||'competencial' as const,compSettings:parent.compSettings,numericItems:parent.numericItems};
 if(fields.every(k=>JSON.stringify(subject[k])===JSON.stringify(values[k])))return subject;
 return {...subject,...values};
}
export function inheritEvaluation(state:AppState):AppState{
 const subjects=state.subjects.map(s=>inheritSubject(state.subjects,s));
 return subjects.every((s,i)=>s===state.subjects[i])?state:{...state,subjects};
}
/** Derived child settings must not create spurious concurrent-edit conflicts. */
export function withoutInheritedEvaluation(state:AppState):AppState{
 return {...state,subjects:state.subjects.map(s=>{
  if(s.isGeneral||!state.subjects.some(p=>p.id===s.parentId))return s;
  const copy={...s};for(const k of fields)delete copy[k];return copy;
 })};
}
