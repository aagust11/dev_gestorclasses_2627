import {GradeWeighting} from '../types';
import {hierarchyWeights,equalWeighting} from './gradeWeighting';
import {qualificationStatusFor} from './qualificationStatus';
import {recoveryResult,hasRecovery,effectiveActivityStatus} from './recoveryModel';
import {testResult,DEFAULT_TEST} from './testScoring';
import { sourceCriterionId } from './activityCriteria';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { 
  Subject, 
  Competency, 
  EvalCriterion, 
  CurricularActivity, 
  Term, 
  TermStudentGrades, 
  TermGradesRecord,
  CompetencyEvaluationSettings 
} from '../types';

export const DEFAULT_COMP_SETTINGS: CompetencyEvaluationSettings = {
  values: {
    AE: 4.0,
    AN: 3.0,
    AS: 2.0,
    NA: 1.0,
  },
  thresholds: {
    AE: 3.75,
    AN: 2.75,
    AS: 2.00,
  },
  maxFailedCompetencies: 2,
};

// Standard colors for NA, AS, AN, AE
export const QUAL_COLORS = {
  NA: {
    bg: 'bg-rose-500',
    text: 'text-white',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    border: 'border-rose-400',
    hex: '#ef4444' // Vermell
  },
  AS: {
    bg: 'bg-amber-400',
    text: 'text-amber-950',
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    border: 'border-amber-400',
    hex: '#f59e0b' // Groc
  },
  AN: {
    bg: 'bg-emerald-500',
    text: 'text-white',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    border: 'border-emerald-400',
    hex: '#10b981' // Verd
  },
  AE: {
    bg: 'bg-blue-600',
    text: 'text-white',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    border: 'border-blue-400',
    hex: '#2563eb' // Blau
  }
};

/**
 * Basic statistical calculations
 */
export function calculateMean(numbers: number[]): number | null {
  if (!numbers || numbers.length === 0) return null;
  const sum = numbers.reduce((acc, val) => acc + val, 0);
  return parseFloat((sum / numbers.length).toFixed(2));
}

export function calculateMedian(numbers: number[]): number | null {
  if (!numbers || numbers.length === 0) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 !== 0) {
    return parseFloat(sorted[mid].toFixed(2));
  }
  return parseFloat(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2));
}

export function calculateMode(values: (string | number)[]): string | number | null {
  if (!values || values.length === 0) return null;
  const counts: Record<string, number> = {};
  values.forEach(v => {
    const key = String(v);
    counts[key] = (counts[key] || 0) + 1;
  });

  let maxCount = 0;
  let bestVal: string = String(values[0]);

  // Order preference for competencials: AE > AN > AS > NA if tie
  const compPriority: Record<string, number> = { AE: 4, AN: 3, AS: 2, NA: 1 };

  Object.entries(counts).forEach(([val, count]) => {
    if (count > maxCount) {
      maxCount = count;
      bestVal = val;
    } else if (count === maxCount) {
      // Tie breaker
      if (compPriority[val] && compPriority[bestVal]) {
        if (compPriority[val] > compPriority[bestVal]) {
          bestVal = val;
        }
      }
    }
  });

  // Try returning number if original was number
  const numVal = Number(bestVal);
  if (!isNaN(numVal) && !compPriority[bestVal]) {
    return numVal;
  }
  return bestVal;
}

/**
 * Score conversion between 0-4 and AE, AN, AS, NA
 */
export function scoreToCompetencial(
  score: number | null | undefined, 
  thresholds = DEFAULT_COMP_SETTINGS.thresholds
): 'AE' | 'AN' | 'AS' | 'NA' {
  if (score === null || score === undefined || isNaN(score)) return 'NA';
  if (score >= thresholds.AE) return 'AE';
  if (score >= thresholds.AN) return 'AN';
  if (score >= thresholds.AS) return 'AS';
  return 'NA';
}

export function competencialToScore(
  qual: 'AE' | 'AN' | 'AS' | 'NA' | string | undefined, 
  values = DEFAULT_COMP_SETTINGS.values
): number {
  if (qual === 'AE') return values.AE;
  if (qual === 'AN') return values.AN;
  if (qual === 'AS') return values.AS;
  return values.NA;
}

export type CalculationMode = 'mean' | 'median' | 'mode';
export const QUAL_ORDER = ['NA', 'AS', 'AN', 'AE'] as const;
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const clamp = (n: number, max = 4) => Math.max(0, Math.min(max, n));

export function getCompSettings(subject?: Subject): CompetencyEvaluationSettings {
  return {
    values: { ...DEFAULT_COMP_SETTINGS.values, ...subject?.compSettings?.values },
    thresholds: { ...DEFAULT_COMP_SETTINGS.thresholds, ...subject?.compSettings?.thresholds },
    maxFailedCompetencies: subject?.compSettings?.maxFailedCompetencies ?? DEFAULT_COMP_SETTINGS.maxFailedCompetencies,
  };
}

// All three methods honour relative weights. Tied modes choose the lower score.
export function weightedStatistic(entries: { score: number; weight: number }[], mode: CalculationMode = 'mean'): number | null {
  const xs = entries.filter(x => valid(x.score) && valid(x.weight) && x.weight > 0).sort((a,b) => a.score-b.score);
  if (!xs.length) return null;
  const total = xs.reduce((s,x) => s+x.weight, 0);
  if (mode === 'mean') return xs.reduce((s,x) => s+x.score*x.weight, 0)/total;
  if (mode === 'mode') {
    const weights = new Map<number,number>();
    xs.forEach(x => weights.set(round(x.score), (weights.get(round(x.score)) || 0)+x.weight));
    let best = xs[0].score, max = -1;
    weights.forEach((w,score) => { if (w > max) { best=xs.find(x=>round(x.score)===score)!.score; max=w; } });
    return best;
  }
  let cumulative = 0;
  for (let i=0;i<xs.length;i++) {
    cumulative += xs[i].weight;
    if (Math.abs(cumulative-total/2) < 1e-9 && xs[i+1]) return (xs[i].score+xs[i+1].score)/2;
    if (cumulative > total/2) return xs[i].score;
  }
  return xs[xs.length-1].score;
}

export function filterActivitiesForPeriod(activities: CurricularActivity[], subjectId: string, periodId: string, terms: Term[]): CurricularActivity[] {
  const acts = activities.filter(a => a.subjectId === subjectId);
  if (periodId === 'annual') return acts;
  const term = terms.find(t => t.id === periodId);
  if (!term) return [];
  return acts.filter(a => !!a.endDate && a.endDate >= term.startDate && a.endDate <= term.endDate);
}

// Raw numeric scores take precedence over their cached qualitative equivalent.
export function getCriterionScore(act: CurricularActivity, studentId: string, criterionId: string, subject: Subject): number | null {
  const recovered=recoveryResult(act,studentId,"criterion:"+criterionId);if(recovered)return recovered.computable;
  const settings = getCompSettings(subject), g = act.grades?.[studentId], cg = g?.criteriaGrades?.[criterionId];
  if (act.assessmentType==='completion'||g?.status === 'exempt') return null;
  if (g?.status === 'not_submitted') return 0;
  if(act.criteriaGradingType?.[criterionId]==='test')return testResult(cg?.testAnswers,act.criteriaTests?.[criterionId]||DEFAULT_TEST)?.normalized??null;
  if (cg) {
    if (valid(cg.rawScore)) {
      const max = act.criteriaMaxScores?.[criterionId] ?? cg.maxScore ?? 10;
      return max > 0 ? clamp(cg.rawScore/max*4) : null;
    }
    if (cg.competencialScore) return settings.values[cg.competencialScore];
    if (valid(cg.normalizedScore)) return clamp(cg.normalizedScore);
    return null;
  }
  // A partially graded activity must not fill its ungraded criteria with its summary.
  if (g?.criteriaGrades || act.criteriaReferences?.[criterionId]) return null;
  if (act.numericGradingType === 'competencial' && g?.competencialScore) return settings.values[g.competencialScore];
  if (valid(g?.score)) return clamp(g.score/10*4);
  return g?.competencialScore ? settings.values[g.competencialScore] : null;
}

export function getActivityScore(act: CurricularActivity, studentId: string, subject: Subject): number | null {
  const recovered=recoveryResult(act,studentId,'global');if(recovered)return recovered.computable;
  if (act.assessmentType==='completion'||effectiveActivityStatus(act,studentId) === 'exempt') return null;
  if (effectiveActivityStatus(act,studentId) === 'not_submitted') return 0;
  if(act.numericAspects?.length)return weightedStatistic(act.numericAspects.map(aspect=>({score:getAspectScore(act,studentId,aspect.id,subject),weight:aspect.weight})));
  if(act.numericGradingType==='test'&&!act.criteriaIds?.length)return testResult(act.grades?.[studentId]?.testAnswers,act.numericTest||DEFAULT_TEST)?.normalized??null;
  if (act.criteriaIds?.length) {
    return weightedStatistic(act.criteriaIds.map(id => ({ score: getCriterionScore(act,studentId,id,subject), weight: act.criteriaWeights?.[id] ?? 1 })).filter(x => valid(x.score)));
  }
  const g=act.grades?.[studentId], settings=getCompSettings(subject);
  if (act.numericGradingType === 'competencial' && g?.competencialScore) return settings.values[g.competencialScore];
  if (valid(g?.score)) return clamp(g.score/10*4);
  return g?.competencialScore ? settings.values[g.competencialScore] : null;
}

export function getAspectScore(act:CurricularActivity,studentId:string,id:string,subject:Subject):number|null {
 const recovered=recoveryResult(act,studentId,'aspect:'+id);if(recovered)return recovered.computable;
 const aspect=act.numericAspects?.find(a=>a.id===id),g=act.grades?.[studentId],grade=g?.aspectGrades?.[id];
 if(!aspect||act.assessmentType==='completion'||g?.status==='exempt')return null;
 if(g?.status==='not_submitted')return 0;
 if(aspect.format==='test')return testResult(grade?.testAnswers,aspect.test||DEFAULT_TEST)?.normalized??null;
 if(aspect.format==='competencial')return grade?.competencialScore?getCompSettings(subject).values[grade.competencialScore]:null;
 return valid(grade?.rawScore)&&aspect.maxScore>0?clamp(grade.rawScore/aspect.maxScore*4):null;
}
export function activityIsEvaluated(act:CurricularActivity,studentId:string,subject:Subject):boolean {
 if(qualificationStatusFor(act,studentId)==='provisional')return false;
 const grade={...act.grades?.[studentId],status:effectiveActivityStatus(act,studentId)};
 if(grade?.status==='exempt')return false;
 if(grade?.status==='not_submitted')return true;
 if(act.assessmentType==='completion')return grade?.completion==='done'||grade?.completion==='not_done';
 const checks=[...(act.criteriaIds||[]).map(id=>getCriterionScore(act,studentId,id,subject)),...(act.numericAspects||[]).map(a=>getAspectScore(act,studentId,a.id,subject))];
 return checks.length?checks.every(n=>n!==null):getActivityScore(act,studentId,subject)!==null;
}
export function activitySummary(activities:CurricularActivity[],studentId:string,subject:Subject){
 let evaluated=0,np=0,done=0,notDone=0,exempt=0;
 for(const a of activities){const g={...a.grades?.[studentId],status:effectiveActivityStatus(a,studentId)};if(g?.status==='exempt'){exempt++;continue;}if(!activityIsEvaluated(a,studentId,subject))continue;evaluated++;if(g?.status==='not_submitted')np++;else if(a.assessmentType==='completion'){if(g?.completion==='done')done++;else if(g?.completion==='not_done')notDone++;}}
 return {evaluated,np,done,notDone,exempt};
}
export function activityGradeLabel(activity:CurricularActivity,studentId:string,subject:Subject){
 const label=baseActivityGradeLabel(activity,studentId,subject);
 return label!=='Pendent'&&label!=='Exempt'&&qualificationStatusFor(activity,studentId)==='provisional'?label+' · Provisional':label;
}
function baseActivityGradeLabel(activity:CurricularActivity,studentId:string,subject:Subject){
 const g={...activity.grades?.[studentId],status:effectiveActivityStatus(activity,studentId)};if(g?.status==='exempt')return 'Exempt';if(g?.status==='not_submitted')return 'NP';
 if(activity.assessmentType==='completion')return g?.completion==='done'?'Fet':g?.completion==='not_done'?'No fet':'Pendent';
 const score=getActivityScore(activity,studentId,subject);return score===null?'Pendent':(score*(subject.evaluationType==='numeric'?2.5:1)).toFixed(2)+' · '+scoreToCompetencial(score,getCompSettings(subject).thresholds)+(hasRecovery(activity,studentId)?' · R':'');
}

// A qualitative override never changes the numerical evidence used by calculations.
function manualLevel(g:{isManual?:boolean;isQualManual?:boolean;qual?:string}|undefined):string|undefined {
  return g?.isManual&&g.isQualManual&&['NA','AS','AN','AE'].includes(g.qual||'')?g.qual:undefined;
}

function computeCompetencial(subject: Subject, activities: CurricularActivity[], competencies: Competency[], criteria: EvalCriterion[], existing: Record<string,TermStudentGrades> | undefined, mode: CalculationMode, failedCEExceptions:ReadonlySet<string>=new Set(),weighting:GradeWeighting=equalWeighting) {
  const result: Record<string,TermStudentGrades>={}, settings=getCompSettings(subject);
  const asGrade=(score: number) => ({score,qual: scoreToCompetencial(score, settings.thresholds)});
  const occurrences=new Map<string,{activity:CurricularActivity;id:string;weight:number}[]>();
  for(const activity of activities)for(const id of activity.criteriaIds||[]){const source=sourceCriterionId(activity,id);const rows=occurrences.get(source)||[];rows.push({activity,id,weight:(activity.weight??1)*(activity.criteriaWeights?.[id]??1)});occurrences.set(source,rows);}
  const criteriaByCompetency=new Map(competencies.map(c=>[c.id,criteria.filter(cr=>cr.competencyId===c.id)]));
  for (const st of subject.students) {
    const old=existing?.[st.id];
    const evidence:Record<string,number>={};
    for(const cr of criteria)evidence[cr.id]=(occurrences.get(cr.id)||[]).filter(({activity,id,weight})=>weight>0&&qualificationStatusFor(activity,st.id)==='definitive'&&getCriterionScore(activity,st.id,id,subject)!==null).reduce((n,x)=>n+x.weight,0);
    const weights=hierarchyWeights(weighting,criteria,competencies,evidence,new Set(Object.keys(old?.criteria||{}).filter(id=>old?.criteria[id]?.isManual)),new Set(Object.keys(old?.competencies||{}).filter(id=>old?.competencies[id]?.isManual)));
    const ca: TermStudentGrades['criteria']={}, ce: TermStudentGrades['competencies']={};
    for (const cr of criteria) {
      const manual=old?.criteria?.[cr.id];
      if (manual?.isManual && valid(manual.score)) { ca[cr.id]={...asGrade(manual.score),isManual:true}; continue; }
      const entries=(occurrences.get(cr.id)||[]).filter(({activity})=>qualificationStatusFor(activity,st.id)==='definitive').map(({activity,id,weight})=>({score:getCriterionScore(activity,st.id,id,subject),weight}));
      const score=weightedStatistic(entries,mode);
      if (score !== null) ca[cr.id]=asGrade(score);
    }
    for (const comp of competencies) {
      const manual=old?.competencies?.[comp.id];
      if (manual?.isManual && valid(manual.score)) { ce[comp.id]={...asGrade(manual.score),isManual:true}; continue; }
      const score=weightedStatistic((criteriaByCompetency.get(comp.id)||[]).filter(c=>ca[c.id]).map(c=>({score:ca[c.id].score,weight:weights.ca[c.id]})),mode);
      if (score !== null) ce[comp.id]=asGrade(score);
    }
    const failed=Object.entries(ce).filter(([id,x])=>weights.ce[id]>0&&x.score < settings.thresholds.AS).length;
    const score=weightedStatistic(Object.entries(ce).map(([id,x])=>({score:x.score,weight:weights.ce[id]})),mode);
    const manual=old?.finalGrade?.isManual && valid(old.finalGrade.score);
    // An explicit final score overrides the automatic failed-competency rule.
    const autoFailed=!manual && !failedCEExceptions.has(st.id) && !!settings.maxFailedCompetencies && failed>=settings.maxFailedCompetencies;
    const finalScore=manual ? old.finalGrade.score : score;
    result[st.id]={criteria:ca,competencies:ce,finalGrade:{score:finalScore,qual:finalScore === null ? '' : (manual?manualLevel(old?.finalGrade):undefined) ?? (autoFailed ? 'NA' : scoreToCompetencial(finalScore,settings.thresholds)),...(manual&&manualLevel(old?.finalGrade)?{isQualManual:true}:{}),isManual:manual,failedCECount:failed,autoFailed}};
  }
  return result;
}

export function calculateCompetencialTermGrades(subject: Subject, activities: CurricularActivity[], competencies: Competency[], criteria: EvalCriterion[], existing?: Record<string,TermStudentGrades>, mode: CalculationMode = 'mean'): Record<string,TermStudentGrades> {
  const all=Object.fromEntries((['mean','median','mode'] as const).map(m=>[m,computeCompetencial(subject,activities,competencies,criteria,existing,m)]));
  const result=all[mode];
  for (const st of subject.students) result[st.id].metrics={mean:all.mean[st.id].finalGrade.score,median:all.median[st.id].finalGrade.score,mode:all.mode[st.id].finalGrade.score};
  return result;
}

function computeNumeric(subject: Subject, activities: CurricularActivity[], existing: Record<string,TermStudentGrades> | undefined, mode: CalculationMode) {
  const result: Record<string,TermStudentGrades>={}, settings=getCompSettings(subject);
  for (const st of subject.students) {
    const old=existing?.[st.id], items: NonNullable<TermStudentGrades['items']>={};
    for (const item of subject.numericItems || []) {
      const manual=old?.items?.[item.id];
      if (manual?.isManual && valid(manual.score)) { items[item.id]={...manual}; continue; }
      const score=weightedStatistic(activities.filter(a=>a.numericItemId===item.id&&qualificationStatusFor(a,st.id)==='definitive').map(a=>{const s=getActivityScore(a,st.id,subject);return {score:s === null ? null : s*2.5,weight:a.weight ?? 1};}),mode);
      if (score !== null) items[item.id]={score};
    }
    const score=weightedStatistic((subject.numericItems || []).filter(i=>items[i.id]).map(i=>({score:items[i.id].score,weight:i.weight})),mode);
    const manual=old?.finalGrade?.isManual && valid(old.finalGrade.score);
    const final=manual ? old.finalGrade.score : score;
    result[st.id]={criteria:{},competencies:{},items,finalGrade:{score:final,qual:final === null ? '' : (manual?manualLevel(old?.finalGrade):undefined) ?? scoreToCompetencial(final/2.5,settings.thresholds),...(manual&&manualLevel(old?.finalGrade)?{isQualManual:true}:{}),isManual:manual}};
  }
  return result;
}

export function calculateNumericTermGrades(subject: Subject, activities: CurricularActivity[], existing?: Record<string,TermStudentGrades>, mode: CalculationMode = 'mean'): Record<string,TermStudentGrades> {
  const all=Object.fromEntries((['mean','median','mode'] as const).map(m=>[m,computeNumeric(subject,activities,existing,m)]));
  const result=all[mode];
  for (const st of subject.students) result[st.id].metrics={mean:all.mean[st.id].finalGrade.score,median:all.median[st.id].finalGrade.score,mode:all.mode[st.id].finalGrade.score};
  return result;
}
function workbook(title: string, headers: string[], rows: (string|number|null)[][], sheetName: string) {
  const wb=XLSX.utils.book_new(), ws=XLSX.utils.aoa_to_sheet([[title],[],headers,...rows]);
  ws['!cols']=headers.map((h,index)=>({wch:index===1?28:Math.min(32,Math.max(14,h.length))}));
  if(rows.length)ws['!autofilter']={ref:XLSX.utils.encode_range({r:2,c:0},{r:rows.length+2,c:headers.length-1})};
  XLSX.utils.book_append_sheet(wb,ws,sheetName);
  return wb;
}
const exportNumber=(n:unknown)=>valid(n)?round(n):null;
const safeName=(s:string)=>s.replace(/[^a-zA-Z0-9À-ÿ_-]/g,'_').slice(0,90);

export function buildTermGradesWorkbook(subject: Subject, periodName: string, criteria: EvalCriterion[], competencies: Competency[], grades: Record<string,TermStudentGrades>, comments: Record<string,string> = {}, activities:CurricularActivity[] = []) {
  const numeric=subject.evaluationType==='numeric';
  const headers=['ID Alumne','Nom Alumne'];
  if(numeric)(subject.numericItems||[]).forEach(i=>headers.push(`${i.code} · ${i.name} (${i.weight}%)`));
  else {
    criteria.forEach(c=>headers.push(`CA ${c.key} /4`,`CA ${c.key} · Qual.`));
    competencies.forEach(c=>headers.push(`CE ${c.key} /4`,`CE ${c.key} · Qual.`));
    headers.push('CE suspeses','NA pel límit de CE');
  }
  headers.push('Mitjana total','Mediana total','Moda total',`Nota final /${numeric?10:4}`,'Qualificació final','Nota final manual','Comentari del període','NP','Activitats avaluades','Fet','No fet');
  const rows=subject.students.map(st=>{
    const g=grades[st.id],row:(string|number|null)[]=[st.id,st.name];
    if(numeric)(subject.numericItems||[]).forEach(i=>row.push(exportNumber(g?.items?.[i.id]?.score)));
    else {
      criteria.forEach(c=>row.push(exportNumber(g?.criteria?.[c.id]?.score),g?.criteria?.[c.id]?.qual||''));
      competencies.forEach(c=>row.push(exportNumber(g?.competencies?.[c.id]?.score),g?.competencies?.[c.id]?.qual||''));
      row.push(g?.finalGrade.failedCECount??null,g?.finalGrade.autoFailed?'Sí':'');
    }
    row.push(exportNumber(g?.metrics?.mean),exportNumber(g?.metrics?.median),exportNumber(g?.metrics?.mode),exportNumber(g?.finalGrade.score),g?.finalGrade.qual||'',g?.finalGrade.isManual?'Sí':'',comments[st.id]||'');
    const summary=activitySummary(activities,st.id,subject);row.push(summary.np,summary.evaluated,summary.done,summary.notDone);
    return row;
  });
  return workbook(`${subject.name} · ${periodName}`,headers,rows,'Qualificacions');
}
export function exportTermGradesToExcel(subject: Subject, periodName: string, criteria: EvalCriterion[], competencies: Competency[], grades: Record<string,TermStudentGrades>, comments: Record<string,string> = {}, activities:CurricularActivity[] = []) {
  XLSX.writeFile(buildTermGradesWorkbook(subject,periodName,criteria,competencies,grades,comments,activities),`Qualificacions_${safeName(subject.name)}_${safeName(periodName)}.xlsx`);
}
export function buildActivitiesWorkbook(subject:Subject,activities:CurricularActivity[],criteria:EvalCriterion[],students:Subject['students']) {
  const headers=['ID Alumne','Nom Alumne','NP','Activitats avaluades','Fet','No fet'];
  const slots=(a:CurricularActivity)=>a.assessmentType==='completion'?[]:[
    ...(a.numericAspects||[]).map(x=>({id:x.id,label:x.label,aspect:true})),
    ...(a.criteriaIds||[]).map(id=>({id,label:a.criteriaCustomLabels?.[id]||criteria.find(c=>c.id===sourceCriterionId(a,id))?.key||id,aspect:false}))
  ];
  const fields=['Puntuació','Màxim','Equivalent /4','Qualificació','Correctes','Blancs','Incorrectes'];
  activities.forEach(a=>{slots(a).forEach(slot=>fields.forEach(field=>headers.push(`${a.code} · ${slot.label} · ${field}`)));headers.push(`${a.code} · Global /${subject.evaluationType==='numeric'?10:4}`,`${a.code} · Resultat`,`${a.code} · Comentari`,`${a.code} · Correctes globals`,`${a.code} · Blancs globals`,`${a.code} · Incorrectes globals`);});
  const rows=students.map(st=>{
    const summary=activitySummary(activities,st.id,subject),row:(string|number|null)[]=[st.id,st.name,summary.np,summary.evaluated,summary.done,summary.notDone];
    activities.forEach(a=>{
      const g=a.grades?.[st.id],status=effectiveActivityStatus(a,st.id),qual=status==='not_submitted'?'NP':status==='exempt'?'Exempt':'';
      slots(a).forEach(slot=>{
        const aspect=a.numericAspects?.find(x=>x.id===slot.id),cg=recoveryResult(a,st.id,(slot.aspect?"aspect:":"criterion:")+slot.id)?.evidence||(slot.aspect?g?.aspectGrades?.[slot.id]:g?.criteriaGrades?.[slot.id]);
        const score=slot.aspect?getAspectScore(a,st.id,slot.id,subject):getCriterionScore(a,st.id,slot.id,subject);
        const answers=status?undefined:cg?.testAnswers,result=testResult(answers,(slot.aspect?aspect?.test:a.criteriaTests?.[slot.id])||DEFAULT_TEST);
        row.push(status?(status==='not_submitted'?0:null):result?.score??cg?.rawScore??cg?.competencialScore??null,result?.max??(cg?.rawScore!=null?(aspect?.maxScore??a.criteriaMaxScores?.[slot.id]??cg.maxScore??10):null),exportNumber(score),qual||(score===null?'Pendent':scoreToCompetencial(score,getCompSettings(subject).thresholds)),answers?.correct??null,answers?.blank??null,answers?.incorrect??null);
      });
      const globalScore=getActivityScore(a,st.id,subject);
      row.push(globalScore===null?null:round(globalScore*(subject.evaluationType==='numeric'?2.5:1)),activityGradeLabel(a,st.id,subject),g?.comment||'',status?null:g?.testAnswers?.correct??null,status?null:g?.testAnswers?.blank??null,status?null:g?.testAnswers?.incorrect??null);
    });return row;
  });
  const wb=workbook(`${subject.name} · Notes de les activitats`,headers,rows,'Activitats');
  const history:any[][]=[['Alumne','Activitat','Inicial','Data inicial','Data recuperació','Aspecte','Evidència original','Real /4','Qualificació real','Computable /4','Qualificació computable','Política','Aplicat','Anul·lació','Observacions','Excepció']];
  for(const a of activities)for(const st of students){const r=a.recoveries?.[st.id];if(!r)continue;for(const attempt of r.attempts)for(const result of attempt.results)history.push([st.name,a.code,r.originalQual,r.originalDate||'No registrada',attempt.date,result.slot.label,JSON.stringify(result.evidence),result.demonstrated,result.demonstratedQual,result.computable,result.computableQual,attempt.policy,attempt.applied?'Sí':'No',r.annulments.find(x=>x.attemptId===attempt.id)?.reason||'',attempt.observations,attempt.exceptionReason]);}
  if(history.length>1)XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(history),'Recuperacions');
  return wb;
}
export function exportActivitiesToExcel(subject: Subject, activities: CurricularActivity[], criteria: EvalCriterion[], students: Subject['students']) {
  XLSX.writeFile(buildActivitiesWorkbook(subject,activities,criteria,students),`Activitats_${safeName(subject.name)}.xlsx`);
}


// One method only: shared by screen selectors and explicit recalculation actions.
export function calculateSubjectMode(subject:Subject,activities:CurricularActivity[],competencies:Competency[],criteria:EvalCriterion[],existing:Record<string,TermStudentGrades>|undefined,mode:CalculationMode,failedCEExceptions:ReadonlySet<string>=new Set(),weighting:GradeWeighting=equalWeighting):Record<string,TermStudentGrades> {
  const competency=computeCompetencial(subject,activities,competencies,criteria,existing,mode,failedCEExceptions,weighting);
  if(subject.evaluationType!=='numeric')return competency;
  const numeric=computeNumeric(subject,activities,existing,mode);
  for(const id of Object.keys(numeric)){numeric[id].criteria=competency[id].criteria;numeric[id].competencies=competency[id].competencies;}
  return numeric;
}

