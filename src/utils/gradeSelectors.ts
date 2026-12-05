import {inheritSubject} from './subjectInheritance';
import {periodWeighting} from './gradeWeighting';
import {failedCEExceptionIds} from './failedCEExceptions';
import {closedPeriod} from './recoveryModel';
import {AppState,CalculationMode,Subject,TermStudentGrades} from '../types';
import {calculateSubjectMode,filterActivitiesForPeriod} from './gradeCalculations';
import {findTermRecord} from './termRecords';
type Grades=Record<string,TermStudentGrades>;
type Entry={refs:unknown[];fingerprint:string;results:Map<string,Grades>};
const cache=new WeakMap<Subject,Entry>();
let calculations=0;
export const gradeCalculationCount=()=>calculations;

// State updates are immutable. Unrelated comments and profile changes retain all
// dependencies. Activity comments may change the array but not the grade fingerprint.
function context(state:AppState,subject:Subject):Entry {
  const refs=[state.activities,state.criteria,state.competencies,state.config.terms,state.termGradesRecords,state.failedCEExceptions,state.subjects];
  const old=cache.get(subject);
  if(old&&refs.every((r,i)=>r===old.refs[i]))return old;
  const activities=(state.activities||[]).filter(a=>a.subjectId===subject.id).map(a=>({qualificationStatus:a.qualificationStatus,recoveries:a.recoveries,assessmentType:a.assessmentType,numericAspects:a.numericAspects,numericTest:a.numericTest,criteriaTests:a.criteriaTests,criteriaGradingType:a.criteriaGradingType,id:a.id,endDate:a.endDate,weight:a.weight,criteriaIds:a.criteriaIds,criteriaReferences:a.criteriaReferences,criteriaWeights:a.criteriaWeights,criteriaMaxScores:a.criteriaMaxScores,numericItemId:a.numericItemId,numericGradingType:a.numericGradingType,grades:Object.fromEntries(Object.entries(a.grades||{}).map(([id,g])=>[id,{qualificationStatus:g.qualificationStatus,aspectGrades:g.aspectGrades,testAnswers:g.testAnswers,completion:g.completion,score:g.score,competencialScore:g.competencialScore,status:g.status,criteriaGrades:g.criteriaGrades}]))}));
  const fingerprint=JSON.stringify([state.subjects.map(s=>[s.id,s.parentId,s.periodWeighting,s.evaluationType,s.compSettings,s.numericItems]),state.failedCEExceptions?.[subject.id],activities,state.criteria,state.competencies,state.config.terms,(state.termGradesRecords||[]).filter(r=>r.subjectId===subject.id)],(key,value)=>key==='metrics'?undefined:value);
  const entry={refs,fingerprint,results:old?.fingerprint===fingerprint?old.results:new Map<string,Grades>()};
  cache.set(subject,entry);return entry;
}
export function periodGrades(state:AppState,subject:Subject,periodId:string,method:CalculationMode,automatic=false):Grades {
  const closed=closedPeriod(state,subject.id,periodId);if(closed)return (automatic?closed.automatic:closed.grades)[method];
  const entry=context(state,subject),key=JSON.stringify([periodId,method,automatic]);
  const cached=entry.results.get(key);if(cached)return cached;
  const record=findTermRecord(state.termGradesRecords,subject.id,periodId,method);
  // Clearing grades suppresses effective results everywhere until recalculation.
  if(!automatic&&record?.cleared){const empty={};entry.results.set(key,empty);return empty;}
  const competencies=state.competencies.filter(c=>c.subjectId===subject.id||c.subjectId===subject.parentId);
  const criteria=state.criteria.filter(c=>competencies.some(ce=>ce.id===c.competencyId));
  const activities=filterActivitiesForPeriod(state.activities||[],subject.id,periodId,state.config.terms);
  const result=calculateSubjectMode(inheritSubject(state.subjects,subject),activities,competencies,criteria,automatic?undefined:record?.students,method,failedCEExceptionIds(state,subject.id,periodId),periodWeighting(state,subject,periodId));
  calculations++;entry.results.set(key,result);return result;
}

