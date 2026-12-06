import test from 'node:test';
import assert from 'node:assert/strict';
import {getInitialState} from '../src/initialState';
import {AppState,Subject} from '../src/types';
import {DEFAULT_COMP_SETTINGS} from '../src/utils/gradeCalculations';
import {periodGrades} from '../src/utils/gradeSelectors';
import {normalizeState} from '../src/storage';
import {inspectImport} from '../src/utils/importValidation';
import {closeEvaluation} from '../src/utils/recoveries';
import {classPeriodSummary} from '../src/utils/classReport';
import {classDossierInput} from '../src/utils/classDossier';
function fixture():AppState {
 const s=getInitialState();
 const subject:Subject={id:'s',name:'Classe',color:'#123456',isGeneral:false,parentId:null,evaluationType:'competencial',compSettings:{...DEFAULT_COMP_SETTINGS,maxFailedCompetencies:2},students:[{id:'u',name:'U'},{id:'v',name:'V'}]};
 s.subjects=[subject];s.schedule=[];s.sessionLogs=[];s.plans=[];
 s.config.terms=[{id:'t1',name:'T1',startDate:'2026-09-01',endDate:'2026-12-31'},{id:'t2',name:'T2',startDate:'2027-01-01',endDate:'2027-03-31'}];
 s.competencies=[0,1,2,3,4].map(i=>({id:'ce'+i,subjectId:'s',key:'CE'+i,description:''}));
 s.criteria=s.competencies.map((c,i)=>({id:'ca'+i,competencyId:c.id,key:'CA'+i,description:''}));
 const criteriaGrades=Object.fromEntries(s.criteria.map((c,i)=>[c.id,{rawScore:i<2?1:4,maxScore:4}]));
 s.activities=[{id:'a',code:'A',subjectId:'s',title:'Prova',description:'',startDate:'2026-09-01',endDate:'2026-10-01',termId:'t1',status:'auto',weight:1,resources:[],criteriaIds:s.criteria.map(c=>c.id),criteriaGradingType:Object.fromEntries(s.criteria.map(c=>[c.id,'numeric'])),criteriaMaxScores:Object.fromEntries(s.criteria.map(c=>[c.id,4])),grades:{u:{criteriaGrades},v:{criteriaGrades}}}];
 return s;
}

for(const numeric of [false,true])test(`Manual final level preserves score, survives import, reports and closure (${numeric?'numeric':'competencial'})`,()=>{
 let s=fixture();
 if(numeric){s.subjects[0].evaluationType='numeric';s.subjects[0].numericItems=[{id:'item',code:'EX',name:'Exercici',weight:100}];s.activities![0].numericItemId='item';s.activities![0].grades!.u.score=4;}
 const score=numeric?4:1.7;
 const computed=periodGrades(s,s.subjects[0],'t1','mean');
 s.termGradesRecords=[{id:'s_t1_mean',subjectId:'s',periodId:'t1',calculationMode:'mean',students:{u:{...computed.u,finalGrade:{score,qual:'AS',isManual:true,isQualManual:true}}}}];
 const before=JSON.stringify(s.activities);
 const imported=JSON.parse(JSON.stringify(s));assert.equal(inspectImport(imported).valid,true);
 s=normalizeState(imported);
 const g=periodGrades(s,s.subjects[0],'t1','mean').u.finalGrade;
 assert.equal(g.score,score);assert.equal(g.qual,'AS');assert.equal(g.isQualManual,true);assert.equal(g.autoFailed||false,false);
 assert.deepEqual(s.activities,JSON.parse(before));
 assert.equal(classPeriodSummary(s,s.subjects[0],'t1','mean').grades.u.finalGrade.qual,'AS');
 assert.match(classDossierInput(s,s.subjects[0],'t1','mean').studentFinalSections!.u[0].rows[0][1],/AS.*manual/);
 const closed=closeEvaluation(s,s.subjects[0],'t1','Tancat');closed.activities=[];
 assert.equal(periodGrades(closed,closed.subjects[0],'t1','mean').u.finalGrade.qual,'AS');
 const automaticLevel=structuredClone(s);automaticLevel.termGradesRecords![0].students.u.finalGrade.isQualManual=false;
 assert.equal(periodGrades(automaticLevel,automaticLevel.subjects[0],'t1','mean').u.finalGrade.qual,'NA');
 const reset=structuredClone(s);reset.termGradesRecords![0].students.u.finalGrade.isManual=false;
 assert.equal(periodGrades(reset,reset.subjects[0],'t1','mean').u.finalGrade.isQualManual,undefined);
 const invalid=structuredClone(s);(invalid.termGradesRecords![0].students.u.finalGrade as any).isQualManual='AS';
 assert.equal(inspectImport(invalid).valid,false);
});
