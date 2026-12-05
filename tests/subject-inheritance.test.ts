import test from 'node:test';
import assert from 'node:assert/strict';
import {getInitialState} from '../src/initialState';
import {inheritEvaluation} from '../src/utils/subjectInheritance';
import {normalizeState} from '../src/storage';
import {combineSharedState} from '../src/utils/sharedEditing';
import {periodGrades} from '../src/utils/gradeSelectors';
import {closeEvaluation} from '../src/utils/recoveries';
import {DEFAULT_COMP_SETTINGS} from '../src/utils/gradeCalculations';
function fixture(){
 const s=getInitialState();s.schedule=[];s.sessionLogs=[];s.plans=[];
 s.subjects=[{id:'p',name:'Mare',color:'#123456',isGeneral:false,isParent:true,parentId:null,students:[],evaluationType:'competencial',compSettings:{...DEFAULT_COMP_SETTINGS,thresholds:{AS:1.9,AN:2.75,AE:3.75},maxFailedCompetencies:2}},{id:'c',name:'Fill',color:'#654321',isGeneral:false,parentId:'p',students:[{id:'u',name:'U'}],compSettings:{...DEFAULT_COMP_SETTINGS,maxFailedCompetencies:0}}];
 s.config.terms=[{id:'t',name:'T',startDate:'2026-09-01',endDate:'2026-12-31'}];
 s.competencies=[{id:'ce',subjectId:'p',key:'CE1',description:''}];s.criteria=[{id:'ca',competencyId:'ce',key:'CA1',description:''}];
 s.activities=[{id:'a',subjectId:'c',code:'A',title:'A',description:'',resources:[],status:'auto',termId:'t',startDate:'2026-09-01',endDate:'2026-10-01',weight:1,criteriaIds:['ca'],criteriaMaxScores:{ca:4},grades:{u:{criteriaGrades:{ca:{rawScore:1.95}}}}}];return s;
}
test('parent evaluation settings apply on reload without touching child identity or frozen history',()=>{
 const raw=fixture(),s=normalizeState(JSON.parse(JSON.stringify(raw)));
 assert.deepEqual(s.subjects[1].compSettings,s.subjects[0].compSettings);
 assert.equal(s.subjects[1].name,'Fill');assert.equal(s.subjects[1].students[0].id,'u');
 assert.equal(periodGrades(raw,raw.subjects[1],'t','mean').u.finalGrade.qual,'AS');
 const closed=closeEvaluation(raw,raw.subjects[1],'t','Tancament');
 const changed={...closed,subjects:closed.subjects.map(x=>x.id==='p'?{...x,compSettings:DEFAULT_COMP_SETTINGS}:x)};
 assert.equal(periodGrades(changed,changed.subjects[1],'t','mean').u.finalGrade.qual,'AS');
 assert.equal(changed.periodSnapshots![0].subject.compSettings!.thresholds.AS,1.9);
 const open={...changed,periodSnapshots:[]};assert.equal(periodGrades(open,open.subjects[1],'t','mean').u.finalGrade.qual,'NA');
});
test('concurrent parent settings and child notes merge and retain authoritative parent settings',()=>{
 const base=inheritEvaluation(fixture());
 const local=inheritEvaluation({...base,subjects:base.subjects.map(x=>x.id==='p'?{...x,compSettings:{...DEFAULT_COMP_SETTINGS,maxFailedCompetencies:3}}:x)});
 const remote={...base,subjects:base.subjects.map(x=>x.id==='c'?{...x,name:'Fill nou'}:x),activities:base.activities.map(a=>({...a,title:'Canvi simultani'}))};
 const merged=combineSharedState(base,local,remote);
 assert.equal(merged.subjects[1].compSettings!.maxFailedCompetencies,3);assert.equal(merged.subjects[1].name,'Fill nou');assert.equal(merged.activities[0].title,'Canvi simultani');
 assert.deepEqual(inheritEvaluation(merged),merged);
});
test('numeric type and item definitions inherit, orphan and independent subjects remain intact',()=>{
 const s=fixture();s.subjects[0]={...s.subjects[0],evaluationType:'numeric',numericItems:[{id:'i',name:'Proves',code:'P',weight:100}]};
 const inherited=inheritEvaluation(s);assert.equal(inherited.subjects[1].evaluationType,'numeric');assert.deepEqual(inherited.subjects[1].numericItems,s.subjects[0].numericItems);
 const orphan={...s,subjects:[s.subjects[1]]};assert.strictEqual(inheritEvaluation(orphan),orphan);
});
