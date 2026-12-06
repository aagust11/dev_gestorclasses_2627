import test from 'node:test';
import assert from 'node:assert/strict';
import {getInitialState} from '../src/initialState';
import {classDossierInput} from '../src/utils/classDossier';
import {buildActivityStudentsPdf} from '../src/utils/activityStudentPdf';
import {closeEvaluation} from '../src/utils/recoveries';
function fixture(){const s=getInitialState();s.schedule=[];s.sessionLogs=[];s.activities=[];s.plans=[];s.competencies=[];s.criteria=[];
 s.subjects=[{id:'s',name:'Classe de prova',color:'#123456',isGeneral:false,parentId:null,students:[{id:'b',name:'Berta Prova'},{id:'a',name:'Anna Prova'}]}];
 s.config.terms=[{id:'t',name:'Primer trimestre',startDate:'2026-09-01',endDate:'2026-12-20'}];
 s.periodComments={s:{t:{a:'Bon progrés en la justificació de les respostes.',b:'Cal revisar les tasques pendents.'}}};s.groupPeriodComments={s:{t:'El grup ha millorat el treball cooperatiu.'}};
 s.studentProfiles={a:{psi:'PRIVAT_PSI',internalNotes:'PRIVAT_TRASPAS'}};
 return s;}
test('dossier scopes data to class and period and retains closed comments',()=>{
 const s=fixture(),input=classDossierInput(s,s.subjects[0],'t','mean');
 assert.equal(input.subject.students.length,2);assert.equal(input.groupReport!.sections.length,3);
 assert.ok(input.groupReport!.intro.some(x=>x.includes('treball cooperatiu')));
 assert.ok(!JSON.stringify(input).includes('PRIVAT_'));
 const closed=closeEvaluation(s,s.subjects[0],'t','Tancament');closed.periodComments={s:{t:{a:'Canvi posterior'}}};
 assert.equal(classDossierInput(closed,s.subjects[0],'t','mean').comments!.a,s.periodComments!.s.t.a);
});
test('group summary and multi-page students have isolated odd-page starts',async()=>{
 const s=fixture();
 const input=classDossierInput(s,s.subjects[0],'t','mean');
 input.studentSections!.a.push({title:'Detall extens',headers:['Criteri','Comentari'],rows:Array.from({length:80},(_,i)=>['CA'+i,'Evidència revisada amb explicació i seguiment.'])});
 const result=await buildActivityStudentsPdf(input);
 assert.deepEqual(result.starts.map(x=>x.id),['a','b']);assert.ok(result.starts[0].page>1);
 assert.ok(result.starts.every(x=>x.page%2===1));assert.ok(result.blankPages.every(x=>x%2===0));
 assert.ok(result.starts[1].page>result.starts[0].page+1);
 const {writeFile}=await import('node:fs/promises');
 await writeFile('/tmp/aula-class-dossier.pdf',new Uint8Array(await result.blob.arrayBuffer()));
 await writeFile('/tmp/aula-class-dossier-pages.json',JSON.stringify({starts:result.starts,blankPages:result.blankPages,pages:result.pages}));
});

test('dossier shows all computed methods, evaluated criteria only, and keeps final summary separate',()=>{
 const s=fixture();
 s.competencies=[{id:'ce',subjectId:'s',key:'CE1',description:'Avaluada'},{id:'empty',subjectId:'s',key:'CE2',description:'No avaluada'}];
 s.criteria=[{id:'ca',competencyId:'ce',key:'CA1',description:'Avaluat'},{id:'ca2',competencyId:'ce',key:'CA2',description:'Sense nota'}];
 s.activities=[{id:'x',subjectId:'s',code:'X',title:'Prova',description:'',resources:[],status:'auto',termId:'t',startDate:'2026-09-01',endDate:'2026-10-01',weight:1,criteriaIds:['ca'],criteriaMaxScores:{ca:4},grades:{a:{criteriaGrades:{ca:{rawScore:3}}}}}];
 s.termGradesRecords=(['median','mode'] as const).map(m=>({id:`s_t_${m}`,subjectId:'s',periodId:'t',calculationMode:m,students:{},cleared:true}));
 const input=classDossierInput(s,s.subjects[0],'t','mean');
 const final=input.studentFinalSections!.a[0];assert.deepEqual(final.rows.map(r=>r[1]),['3.00 AN','3.00 AN','3.00 AN']);
 assert.ok(final.rows[1][2].includes('Calculada'));assert.ok(final.rows[2][2].includes('Calculada'));
 assert.equal(input.studentSections!.a.find(s=>s.title.startsWith('Competències'))!.rows.length,1);
 assert.equal(input.studentSections!.a.find(s=>s.title.startsWith('Criteris'))!.rows.length,1);
 assert.ok(!input.studentSections!.b.some(s=>s.title.startsWith('Competències')));
 assert.ok(!input.studentSections!.a.some(s=>s.title.startsWith('Qualificació')));
 const locked=closeEvaluation(s,s.subjects[0],'t','Tancat');
 locked.activities=[];
 assert.equal(classDossierInput(locked,s.subjects[0],'t','mean').studentFinalSections!.a[0].rows[1][1],'3.00 AN');
});
