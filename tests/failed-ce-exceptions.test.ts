import test from 'node:test';
import assert from 'node:assert/strict';
import {getInitialState} from '../src/initialState';
import {AppState,Subject} from '../src/types';
import {DEFAULT_COMP_SETTINGS} from '../src/utils/gradeCalculations';
import {periodGrades} from '../src/utils/gradeSelectors';
import {setFailedCEException,clearPeriodGrades} from '../src/utils/failedCEExceptions';
import {normalizeState} from '../src/storage';
import {inspectImport} from '../src/utils/importValidation';
import {closeEvaluation} from '../src/utils/recoveries';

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
test('CE exception is shared by methods, scoped to pupil and period, recalculates and can be reversed',()=>{
 const s=fixture(),subject=s.subjects[0];
 for(const m of ['mean','median','mode'] as const)assert.equal(periodGrades(s,subject,'t1',m).u.finalGrade.qual,'NA');
 const next=setFailedCEException(s,'s','t1','u',true);
 for(const m of ['mean','median','mode'] as const){
  const before=periodGrades(s,subject,'t1',m).u,after=periodGrades(next,subject,'t1',m).u;
  assert.equal(after.finalGrade.score,before.finalGrade.score);
  assert.notEqual(after.finalGrade.qual,'NA');assert.equal(after.finalGrade.autoFailed,false);
  assert.equal(after.finalGrade.isManual,undefined);
  assert.deepEqual(after.criteria,before.criteria);
  assert.equal(periodGrades(next,subject,'t1',m).v.finalGrade.qual,'NA');
  assert.equal(periodGrades(next,subject,'annual',m).u.finalGrade.qual,'NA');
 }
 assert.equal(periodGrades(setFailedCEException(next,'s','t1','u',false),subject,'t1','mean').u.finalGrade.qual,'NA');
 const reload=normalizeState(JSON.parse(JSON.stringify(next)));
 assert.notEqual(periodGrades(reload,reload.subjects[0],'t1','mean').u.finalGrade.qual,'NA');
 assert.equal(inspectImport({...next,failedCEExceptions:{s:{t1:{u:'bad'}}}}).valid,false);
});
test('exception restores automatic final while preserving manual competencies and closed history',()=>{
 const s=fixture(),subject=s.subjects[0],students=periodGrades(s,subject,'t1','mean');
 s.termGradesRecords=[{id:'r',subjectId:'s',periodId:'t1',calculationMode:'mean',students:{u:{...students.u,competencies:{...students.u.competencies,ce4:{score:3,qual:'AN',isManual:true}},finalGrade:{score:0,qual:'NA',isManual:true}}}}];
 const next=setFailedCEException(s,'s','t1','u',true);
 assert.equal(next.termGradesRecords![0].students.u.finalGrade.isManual,false);
 assert.equal(next.termGradesRecords![0].students.u.competencies.ce4.isManual,true);
 assert.equal(periodGrades(next,subject,'t1','mean').u.finalGrade.score,2.6);
 const closed=closeEvaluation(next,subject,'t1','Tancament');
 assert.throws(()=>setFailedCEException(closed,'s','t1','u',false),/reobrir/);
 const changed={...closed,failedCEExceptions:{s:{t1:{u:false}}}};
 assert.deepEqual(periodGrades(changed,subject,'t1','mean'),periodGrades(closed,subject,'t1','mean'));
});

test('clearing period restores failure rule for every pupil and method, scoped to that class and period',()=>{
 const s=fixture(),subject=s.subjects[0];
 const waived=setFailedCEException(setFailedCEException(s,'s','t1','u',true),'s','t1','v',true);
 waived.failedCEExceptions!.s.t2={u:true};waived.failedCEExceptions!.other={t1:{u:true}};
 const cleared=clearPeriodGrades(waived,'s','t1');
 assert.equal(cleared.failedCEExceptions!.s.t1,undefined);
 assert.deepEqual(cleared.failedCEExceptions!.s.t2,{u:true});assert.deepEqual(cleared.failedCEExceptions!.other,{t1:{u:true}});
 assert.strictEqual(cleared.activities,waived.activities);
 for(const m of ['mean','median','mode'] as const){
  assert.deepEqual(periodGrades(cleared,subject,'t1',m),{});
  assert.equal(periodGrades(cleared,subject,'t1',m,true).u.finalGrade.autoFailed,true);
  const recalculated={...cleared,termGradesRecords:cleared.termGradesRecords!.filter(r=>r.periodId!=='t1')};
  for(const id of ['u','v'])assert.equal(periodGrades(recalculated,subject,'t1',m)[id].finalGrade.qual,'NA');
 }
 assert.equal(waived.failedCEExceptions!.s.t1.u,true);
 assert.throws(()=>clearPeriodGrades(closeEvaluation(waived,subject,'t1','Tancat'),'s','t1'),/reobrir/);
});
