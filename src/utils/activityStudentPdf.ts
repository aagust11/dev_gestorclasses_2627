// Load PDF dependencies with the app: open tabs must survive Pages deployments.
import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import font from './reportFont';
import {Subject,CurricularActivity,EvalCriterion,StudentCriterionGrade} from '../types';
import {activityGradeLabel,activitySummary,getCriterionScore,getAspectScore,getCompSettings,scoreToCompetencial} from './gradeCalculations';
import {sourceCriterionId} from './activityCriteria';
import {effectiveActivityStatus,recoveryResult} from './recoveryModel';
import {qualificationStatusFor} from './qualificationStatus';
import {REPORT_NOTICE,ReportDocument,ReportSection} from './reportDocument';
const number=(n:number|null|undefined)=>n==null?'—':new Intl.NumberFormat('ca',{maximumFractionDigits:2}).format(n);
export type ActivityPdfInput={subject:Subject;activities:CurricularActivity[];criteria:EvalCriterion[];periodName:string;teacher?:{fullName:string;email:string};comments?:Record<string,string>;locked?:boolean;groupReport?:ReportDocument;studentFinalSections?:Record<string,ReportSection[]>;studentSections?:Record<string,ReportSection[]>};

export function studentActivityRows(input:ActivityPdfInput,activity:CurricularActivity,studentId:string){
 const g=activity.grades?.[studentId],status=effectiveActivityStatus(activity,studentId);
 const evidence=(cg:StudentCriterionGrade|undefined,max:number)=>{
  if(status)return status==='exempt'?'Exempt':'NP';
  if(cg?.testAnswers)return `Correctes: ${cg.testAnswers.correct}; blancs: ${cg.testAnswers.blank}; incorrectes: ${cg.testAnswers.incorrect}`;
  if(cg?.rawScore!=null)return `${number(cg.rawScore)} / ${number(max)}`;
  return cg?.competencialScore||'—';
 };
 const slots=activity.assessmentType==='completion'?[]:[
  ...(activity.numericAspects||[]).map(a=>({id:a.id,label:a.label,aspect:true,max:a.maxScore,weight:a.weight})),
  ...(activity.criteriaIds||[]).map(id=>({id,label:[input.criteria.find(c=>c.id===sourceCriterionId(activity,id))?.key||sourceCriterionId(activity,id),activity.criteriaCustomLabels?.[id]].filter(Boolean).join(' · '),aspect:false,max:activity.criteriaMaxScores?.[id]??g?.criteriaGrades?.[id]?.maxScore??10,weight:activity.criteriaWeights?.[id]??1}))
 ];
 const rows=slots.map(slot=>{
  const recovered=recoveryResult(activity,studentId,(slot.aspect?'aspect:':'criterion:')+slot.id);
  const cg=recovered?.evidence||(slot.aspect?g?.aspectGrades?.[slot.id]:g?.criteriaGrades?.[slot.id]);
  const score=slot.aspect?getAspectScore(activity,studentId,slot.id,input.subject):getCriterionScore(activity,studentId,slot.id,input.subject);
  const qual=status==='exempt'?'Exempt':status==='not_submitted'?'NP':score===null?'Pendent':scoreToCompetencial(score,getCompSettings(input.subject).thresholds);
  return [slot.label,evidence(cg,recovered?.slot.max??slot.max),number(score),qual+(recovered?' · R':''),number(slot.weight)];
 });
 if(!slots.length&&g?.testAnswers)rows.push(['Test global',evidence({testAnswers:g.testAnswers},10),'','','']);
 return rows;
}

/** One student's entire block starts on an odd physical PDF page; spacer pages stay empty. */
export async function buildActivityStudentsPdf(input:ActivityPdfInput){
 const pdf=new jsPDF();pdf.addFileToVFS('AulaReport.ttf',font);pdf.addFont('AulaReport.ttf','AulaReport','normal');pdf.addFont('AulaReport.ttf','AulaReport','bold');pdf.setFont('AulaReport');
 const starts:{id:string;page:number}[]=[],blankPages:number[]=[],owners=new Map<number,string>();
 let y=20;
 const newPage=()=>{pdf.addPage();y=20;};
 const paragraph=(text:string,size=10)=>{
  pdf.setFontSize(size);pdf.setTextColor(25,40,60);
  for(const line of pdf.splitTextToSize(text||' ',174)){if(y>266)newPage();pdf.text(line,18,y);y+=size*.45+1;}y+=3;
 };
 const sections=(items:ReportSection[])=>{for(const section of items){
  if(y>230)newPage();paragraph(section.title,12);
  autoTable(pdf,{startY:y,margin:{left:18,right:18,top:20,bottom:27},head:[section.headers],body:section.rows.length?section.rows:[section.headers.map((_,i)=>i?'':'Sense registres')],styles:{font:'AulaReport',fontSize:8,cellPadding:2,overflow:'linebreak'},headStyles:{fillColor:[40,67,100]},alternateRowStyles:{fillColor:[243,246,250]},rowPageBreak:'avoid'});
  y=(pdf as any).lastAutoTable.finalY+8;
 }};
 if(input.groupReport){
  paragraph(input.groupReport.title,17);
  paragraph(`Data: ${new Date().toLocaleDateString('ca-ES')}`,9);
  if(input.teacher)paragraph(`Docent: ${input.teacher.fullName} · ${input.teacher.email}`,9);
  input.groupReport.intro.filter(Boolean).forEach(t=>paragraph(t,9));
  sections(input.groupReport.sections);
  for(let page=1;page<=pdf.getNumberOfPages();page++)owners.set(page,'Resum del grup · '+input.subject.name);
 }
 const students=[...input.subject.students].sort((a,b)=>a.name.localeCompare(b.name,'ca',{numeric:true,sensitivity:'base'}));
 if(!students.length)throw Error('No hi ha alumnes per exportar.');
 const activities=[...input.activities].sort((a,b)=>a.endDate.localeCompare(b.endDate)||a.code.localeCompare(b.code,'ca',{numeric:true}));
 for(const [index,student]of students.entries()){
  if(index||input.groupReport){if(pdf.getNumberOfPages()%2===1){newPage();blankPages.push(pdf.getNumberOfPages());}newPage();}
  const start=pdf.getNumberOfPages();starts.push({id:student.id,page:start});
  paragraph(student.name,17);paragraph(`${input.subject.name} · ${input.periodName}`,12);
  paragraph(`${input.groupReport?'Informe individual':'Notes de les activitats'} · ${new Date().toLocaleDateString('ca-ES')}${input.locked?' · Avaluació tancada':''}`,9);
  if(input.teacher)paragraph(`Docent: ${input.teacher.fullName} · ${input.teacher.email}`,9);
  const summary=activitySummary(activities,student.id,input.subject);
  paragraph(`NP: ${summary.np} / ${summary.evaluated} activitats avaluades · Fet: ${summary.done} · No fet: ${summary.notDone}`,9);
  paragraph('Les notes provisionals es mostren, però no computen en els càlculs ni com a corregides. Exempt: no computa. NP: compta com a zero quan és definitiu.',8);
  if(!input.studentFinalSections&&input.comments?.[student.id])paragraph('Comentari del període: '+input.comments[student.id],10);
  sections(input.studentSections?.[student.id]||[]);
  if(!activities.length)paragraph('No hi ha activitats en aquest període.');
  for(const activity of activities){
   if(y>225)newPage();
   paragraph(activity.code+' · '+activity.title,12);
   paragraph(`Lliurament: ${activity.endDate||'Sense data'} · Pes activitat: ${number(activity.weight??1)} · ${qualificationStatusFor(activity,student.id)==='provisional'?'Provisional':'Definitiva'}`,8);
   paragraph('Resultat: '+activityGradeLabel(activity,student.id,input.subject),10);
   const rows=studentActivityRows(input,activity,student.id);
   if(rows.length){
    if(y>245)newPage();
    autoTable(pdf,{startY:y,margin:{left:18,right:18,top:20,bottom:27},head:[['CA / aspecte','Nota introduïda','Equivalent /4','Nivell','Pes intern']],body:rows,styles:{font:'AulaReport',fontSize:8,cellPadding:2,overflow:'linebreak'},headStyles:{fillColor:[40,67,100]},alternateRowStyles:{fillColor:[243,246,250]},columnStyles:{0:{cellWidth:52},1:{cellWidth:50},2:{cellWidth:27},3:{cellWidth:25},4:{cellWidth:20}},rowPageBreak:'avoid'});
    y=(pdf as any).lastAutoTable.finalY+6;
   }
   if(activity.grades?.[student.id]?.comment)paragraph('Comentari: '+activity.grades[student.id].comment,9);
   if(activity.gradingComment)paragraph('Comentari general de l’activitat: '+activity.gradingComment,9);
   const history=activity.recoveries?.[student.id];
   if(history){
    paragraph(`Avaluació inicial: ${history.originalQual} · ${history.originalDate||'Data no registrada'}`,9);
    for(const attempt of history.attempts){
     const annulled=history.annulments.some(a=>a.attemptId===attempt.id);
     paragraph(`Recuperació ${attempt.date}: ${annulled?'anul·lada':attempt.applied?'aplicada':'no aplicada'} · ${attempt.policy==='none'?'sense penalització':attempt.policy==='cap_as'?'màxim AS':'reducció d’un nivell'}`,9);
     for(const result of attempt.results)paragraph(`${result.slot.label}: real ${number(result.demonstrated)}/4 ${result.demonstratedQual}; computable ${number(result.computable)}/4 ${result.computableQual}`,8);
     if(attempt.observations)paragraph(attempt.observations,9);
    }
   }
   y+=3;
  }
  if(input.studentFinalSections){
   sections(input.studentFinalSections[student.id]||[]);
   if(input.comments?.[student.id])paragraph('Comentari del període: '+input.comments[student.id],10);
  }
  for(let page=start;page<=pdf.getNumberOfPages();page++)owners.set(page,student.name);
 }
 const pages=pdf.getNumberOfPages();
 for(let page=1;page<=pages;page++){
  if(blankPages.includes(page))continue;
  pdf.setPage(page);pdf.setFontSize(7);pdf.setTextColor(115,115,115);
  pdf.text(pdf.splitTextToSize(owners.get(page)||'',174)[0]||'',18,10);
  pdf.text(pdf.splitTextToSize(REPORT_NOTICE,166),18,283);
  pdf.text(`${page} / ${pages}`,192,293,{align:'right'});
 }
 return {blob:pdf.output('blob'),starts,blankPages,pages};
}
export async function downloadActivityStudentsPdf(input:ActivityPdfInput){
 const {blob}=await buildActivityStudentsPdf(input);
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;
 a.download=(`${input.groupReport?'Informe_classe':'Notes_activitats'}_${input.subject.name}_${input.periodName}`).replace(/[^\p{L}\p{N}_-]+/gu,'_')+'.pdf';
 a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
