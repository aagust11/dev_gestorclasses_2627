import {CurricularActivity,Subject,EvalCriterion} from '../types';
import {getActivityScore,getCriterionScore,getAspectScore,getCompSettings,scoreToCompetencial,activityIsEvaluated} from './gradeCalculations';
import {effectiveActivityStatus} from './recoveryModel';
import {qualificationStatusFor} from './qualificationStatus';
import {sourceCriterionId} from './activityCriteria';

export function activityDistribution(activity:CurricularActivity,subject:Subject,criteria:EvalCriterion[]){
 const completion=activity.assessmentType==='completion';
 const slots=completion?[]:[...(activity.numericAspects||[]).map(a=>({id:'aspect:'+a.id,label:a.label,score:(id:string)=>getAspectScore(activity,id,a.id,subject)})),...(activity.criteriaIds||[]).map(id=>({id:'criterion:'+id,label:activity.criteriaCustomLabels?.[id]||criteria.find(c=>c.id===sourceCriterionId(activity,id))?.key||id,score:(student:string)=>getCriterionScore(activity,student,id,subject)}))];
 const rows=[{id:'global',label:'Global de l’activitat',score:(id:string)=>getActivityScore(activity,id,subject)},...slots];
 return rows.map(row=>{
  const counts={NA:0,AS:0,AN:0,AE:0},result={id:row.id,label:row.label,counts,evaluated:0,np:0,exempt:0,pending:0,provisional:0,done:0,notDone:0,total:subject.students.length};
  for(const st of subject.students){
   const status=effectiveActivityStatus(activity,st.id);
   if(status==='exempt'){result.exempt++;continue;}
   if(qualificationStatusFor(activity,st.id)==='provisional'){result.provisional++;continue;}
   if(completion){if(status==='not_submitted'){result.np++;result.evaluated++;}else if(activity.grades?.[st.id]?.completion==='done'){result.done++;result.evaluated++;}else if(activity.grades?.[st.id]?.completion==='not_done'){result.notDone++;result.evaluated++;}else result.pending++;continue;}
   const score=row.score(st.id);
   if(score===null||!Number.isFinite(score)||(row.id==='global'&&!activityIsEvaluated(activity,st.id,subject))){result.pending++;continue;}
   result.evaluated++;if(status==='not_submitted')result.np++;
   counts[scoreToCompetencial(score,getCompSettings(subject).thresholds)]++;
  }
  return result;
 });
}
