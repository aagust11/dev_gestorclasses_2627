import {AppState,Subject,CalculationMode} from '../types';
import {buildClassReport} from './classReport';
import {periodGrades} from './gradeSelectors';
import {closedPeriod,periodCommentsFor} from './recoveryModel';
import {filterActivitiesForPeriod} from './gradeCalculations';
import {inheritSubject} from './subjectInheritance';
import {subjectAttendance} from './attendance';
import {comparedGradeText,reportMethods,reportMethodNames} from './studentReport';
import {ActivityPdfInput} from './activityStudentPdf';
import {ReportSection} from './reportDocument';
/** Export only the selected class and period; never private profile fields. */
export function classDossierInput(state:AppState,live:Subject,periodId:string,method:CalculationMode):ActivityPdfInput{
 const snapshot=closedPeriod(state,live.id,periodId),subject=snapshot?.subject||inheritSubject(state.subjects,live);
 const periodName=periodId==='annual'?'Curs complet':state.config.terms.find(t=>t.id===periodId)?.name||periodId;
 const competencies=(snapshot?.competencies||state.competencies).filter(c=>c.subjectId===subject.id||c.subjectId===subject.parentId).sort((a,b)=>a.key.localeCompare(b.key,'ca',{numeric:true}));
 const criteria=(snapshot?.criteria||state.criteria).filter(c=>competencies.some(ce=>ce.id===c.competencyId)).sort((a,b)=>a.key.localeCompare(b.key,'ca',{numeric:true}));
 const grades=Object.fromEntries(reportMethods.map(m=>[m,periodGrades(state,subject,periodId,m)]));
 const auto=Object.fromEntries(reportMethods.map(m=>[m,periodGrades(state,subject,periodId,m,true)]));
 const finalSections:Record<string,ReportSection[]>={};
 const attendance=subjectAttendance(state,subject,periodId);
 const studentSections=Object.fromEntries(subject.students.map(st=>{
  const resolved=Object.fromEntries(reportMethods.map(m=>[m,grades[m]?.[st.id]||auto[m]?.[st.id]]));
  const calculatedOnly=(m:CalculationMode)=>!grades[m]?.[st.id]&&!!resolved[m];
  finalSections[st.id]=[{title:`Qualificació del període · escala /${subject.evaluationType==='numeric'?10:4}`,headers:['Mètode','Nota final','Observacions'],rows:reportMethods.map(m=>[reportMethodNames[m],comparedGradeText(resolved[m]?.finalGrade,auto[m]?.[st.id]?.finalGrade),[calculatedOnly(m)?(snapshot?'Càlcul conservat en tancar l’avaluació; sense nota consolidada':'Calculada des de les activitats; notes del resum esborrades'):'',resolved[m]?.finalGrade.autoFailed?`NA pel límit de CE suspeses (${resolved[m].finalGrade.failedCECount})`:''].filter(Boolean).join(' · ')])}];
  const sections:ReportSection[]=[];
  const evaluatedCE=competencies.filter(c=>reportMethods.some(m=>Number.isFinite(resolved[m]?.competencies?.[c.id]?.score)));
  const evaluatedCA=criteria.filter(c=>reportMethods.some(m=>Number.isFinite(resolved[m]?.criteria?.[c.id]?.score)));
  if(reportMethods.some(calculatedOnly))sections.push({title:'Origen dels càlculs',headers:['Informació'],rows:[['Els mètodes sense resum es mostren amb el càlcul automàtic disponible. En avaluacions tancades es fa servir el càlcul conservat al tancament. Exportar no restaura ni modifica les notes desades.']]});
  if(subject.evaluationType==='numeric'&&subject.numericItems?.length)sections.push({title:'Ítems numèrics · escala /10',headers:['Ítem','Pes',...reportMethods.map(m=>reportMethodNames[m])],rows:subject.numericItems.map(item=>[item.code+' · '+item.name,item.weight+'%',...reportMethods.map(m=>comparedGradeText(resolved[m]?.items?.[item.id],auto[m][st.id]?.items?.[item.id]))])});
  if(evaluatedCE.length)sections.push({title:'Competències · escala /4',headers:['Competència',...reportMethods.map(m=>reportMethodNames[m])],rows:evaluatedCE.map(c=>[c.key+' · '+c.description,...reportMethods.map(m=>comparedGradeText(resolved[m]?.competencies?.[c.id],auto[m][st.id]?.competencies?.[c.id]))])});
  if(evaluatedCA.length)sections.push({title:'Criteris d’avaluació · escala /4',headers:['Criteri',...reportMethods.map(m=>reportMethodNames[m])],rows:evaluatedCA.map(c=>[c.key+' · '+c.description,...reportMethods.map(m=>comparedGradeText(resolved[m]?.criteria?.[c.id],auto[m][st.id]?.criteria?.[c.id]))])});
  const a=attendance[st.id];sections.push({title:'Assistència del període',headers:['Sessions previstes','Amb registre','Faltes','Retards','Sense registre'],rows:[[a?.total,a?.recorded,a?.absent,a?.late,a?.pending].map(n=>String(n??0))]});
  return [st.id,sections];
 }));
 const group=buildClassReport(state,subject,periodId,method);
 group.sections[2].rows.sort((a,b)=>a[0].localeCompare(b[0],'ca',{numeric:true,sensitivity:'base'}));
 const groupComment=snapshot?.groupComment??state.groupPeriodComments?.[subject.id]?.[periodId];
 return {subject,periodName,criteria,teacher:state.config.teacherProfile,locked:!!snapshot,comments:periodCommentsFor(state,subject.id,periodId),activities:snapshot?.activities||filterActivitiesForPeriod(state.activities||[],subject.id,periodId,state.config.terms),studentSections,studentFinalSections:finalSections,
  groupReport:{...group,intro:[...group.intro,...(groupComment?['Comentari del grup: '+groupComment]:[]),'Cada informe individual comença en una pàgina imparella. Imprimeix a doble cara, amb gir pel costat llarg i sense eliminar les pàgines en blanc.'],sections:group.sections.slice(0,3)}};
}
