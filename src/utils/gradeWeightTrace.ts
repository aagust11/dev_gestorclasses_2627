import {GradeWeighting} from '../types';
import {hierarchyWeights,equalWeighting} from './gradeWeighting';
import {CurricularActivity,Subject,EvalCriterion,Competency,TermStudentGrades} from '../types';
import {sourceCriterionId} from './activityCriteria';
import {getCriterionScore} from './gradeCalculations';
import {qualificationStatusFor} from './qualificationStatus';
import {effectiveActivityStatus,recoveryResult} from './recoveryModel';

export function gradeWeightTrace(subject:Subject,activities:CurricularActivity[],criteria:EvalCriterion[],competencies:Competency[],studentId?:string,grade?:TermStudentGrades,weighting:GradeWeighting=equalWeighting){
 const ca=criteria.map(criterion=>{
  const manual=!!grade?.criteria?.[criterion.id]?.isManual;
  const rows=activities.flatMap(activity=>(activity.criteriaIds||[]).flatMap((id,index)=>{
   if(sourceCriterionId(activity,id)!==criterion.id)return [];
   const activityWeight=activity.weight??1,criterionWeight=activity.criteriaWeights?.[id]??1,weight=activityWeight*criterionWeight;
   const score=studentId?getCriterionScore(activity,studentId,id,subject):null;
   const recovered=!!studentId&&!!recoveryResult(activity,studentId,'criterion:'+id);
   const status=studentId?effectiveActivityStatus(activity,studentId):undefined;
   const reason=!studentId?(weight>0?'Configurat':'Pes zero'):qualificationStatusFor(activity,studentId)==='provisional'?'Provisional':manual?'CA manual':!(weight>0)?'Pes zero':score===null?(status==='exempt'?'Exempt':activity.assessmentType==='completion'?'Fet/No fet, sense nota':'Pendent'):recovered?'Recuperació':status==='not_submitted'?'NP · 0':'Computa';
   const included=studentId?['Computa','Recuperació','NP · 0'].includes(reason):weight>0;
   return [{activityId:activity.id,code:activity.code,title:activity.title,date:activity.endDate,occurrenceId:id,index,label:activity.criteriaCustomLabels?.[id]||criterion.key,activityWeight,criterionWeight,weight,score,reason,included}];
  }));
  const totalWeight=rows.filter(r=>r.included).reduce((sum,r)=>sum+r.weight,0);
  const evidenceWeight=rows.filter(r=>r.weight>0&&(!studentId||(qualificationStatusFor(activities.find(a=>a.id===r.activityId)!,studentId)==='definitive'&&r.score!==null))).reduce((n,r)=>n+r.weight,0);
  return {criterion,manual,evidenceWeight,score:grade?.criteria?.[criterion.id]?.score,activityCount:new Set(rows.map(r=>r.activityId)).size,contributingActivities:new Set(rows.filter(r=>r.included).map(r=>r.activityId)).size,totalWeight,rows:rows.map(r=>({...r,percent:r.included&&totalWeight>0?r.weight/totalWeight*100:0}))};
 });
 const weights=hierarchyWeights(weighting,criteria,competencies,Object.fromEntries(ca.map(c=>[c.criterion.id,c.evidenceWeight])),new Set(ca.filter(c=>c.manual).map(c=>c.criterion.id)),new Set(competencies.filter(c=>grade?.competencies?.[c.id]?.isManual).map(c=>c.id)));
 const availableCE=competencies.filter(c=>studentId?Number.isFinite(grade?.competencies?.[c.id]?.score):ca.some(x=>x.criterion.competencyId===c.id&&x.totalWeight>0&&weights.ca[x.criterion.id]>0)).reduce((n,c)=>n+weights.ce[c.id],0);
 return competencies.map(competency=>{
  const children=ca.filter(c=>c.criterion.competencyId===competency.id);
  const included=children.filter(c=>studentId?Number.isFinite(c.score):c.totalWeight>0);
  const totalCA=included.reduce((n,c)=>n+weights.ca[c.criterion.id],0);
  const manual=!!grade?.competencies?.[competency.id]?.isManual;
  const finalManual=!!grade?.finalGrade?.isManual;
  return {competency,manual,score:grade?.competencies?.[competency.id]?.score,activityCount:new Set(children.flatMap(c=>c.rows.map(r=>r.activityId))).size,
   contributingActivities:new Set(children.flatMap(c=>c.rows.filter(r=>r.included).map(r=>r.activityId))).size,
   finalPercent:studentId&&subject.evaluationType!=='numeric'&&!finalManual&&Number.isFinite(grade?.competencies?.[competency.id]?.score)&&availableCE>0?weights.ce[competency.id]/availableCE*100:null,
   criteria:children.map(c=>({...c,cePercent:!manual&&included.includes(c)&&totalCA>0?weights.ca[c.criterion.id]/totalCA*100:0}))};
 });
}
