import test from 'node:test';
import assert from 'node:assert/strict';
import {getInitialState} from '../src/initialState';
import {GradeWeighting,Subject} from '../src/types';
import {calculateSubjectMode} from '../src/utils/gradeCalculations';
import {periodGrades} from '../src/utils/gradeSelectors';
import {gradeWeightTrace} from '../src/utils/gradeWeightTrace';
import {periodWeighting} from '../src/utils/gradeWeighting';
import {closeEvaluation} from '../src/utils/recoveries';
import {inspectImport} from '../src/utils/importValidation';
import {normalizeState} from '../src/storage';
function fixture(){
 const s=getInitialState();
 const parent:Subject={id:'p',name:'Mare',color:'#123456',isGeneral:false,isParent:true,parentId:null,students:[]};
 s.subjects=[parent,{...parent,id:'s',name:'Fill',isParent:false,parentId:'p',students:[{id:'u',name:'U'}]},{...parent,id:'s2',name:'Fill2',isParent:false,parentId:'p',students:[{id:'u',name:'U'}]}];
 s.schedule=[];s.sessionLogs=[];s.plans=[];s.config.terms=[{id:'t',name:'T1',startDate:'2026-09-01',endDate:'2026-12-31'}];
 s.competencies=['ce1','ce2'].map(id=>({id,key:id,subjectId:'p',description:''}));
 s.criteria=['a','b','c'].map((id,i)=>({id,key:id,competencyId:i<2?'ce1':'ce2',description:''}));
 s.activities=['s','s2'].map(subjectId=>({id:'act'+subjectId,subjectId,code:'A',termId:'t',title:'Prova',description:'',resources:[],status:'auto' as const,weight:1,startDate:'2026-09-01',endDate:'2026-10-01',criteriaIds:['a','b','c'],criteriaWeights:{a:35,b:10,c:5},criteriaMaxScores:{a:4,b:4,c:4},grades:{u:{criteriaGrades:{a:{rawScore:4},b:{rawScore:1},c:{rawScore:2}}}}}));
 return s;
}
const near=(a:number|null,b:number)=>assert.ok(a!==null&&Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('four hierarchy modes preserve evidence and calculate distinct expected means',()=>{
 const s=fixture(),subject=s.subjects[1],a=s.activities.filter(a=>a.subjectId==='s');
 const configs:GradeWeighting[]=[{mode:'equal'},{mode:'criteria'},{mode:'weighted'},{mode:'custom',criteria:{a:1,b:3},competencies:{ce1:1,ce2:3}}];
 const expected=[2.25,8/3,3.2,1.9375];
 configs.forEach((config,i)=>{
  const g=calculateSubjectMode(subject,a,s.competencies,s.criteria,undefined,'mean',new Set(),config).u;
  near(g.finalGrade.score,expected[i]);assert.equal(g.criteria.a.score,4);
  const trace=gradeWeightTrace(subject,a,s.criteria,s.competencies,'u',g,config);
  near(trace.reduce((n,ce)=>n+ce.score!*(ce.finalPercent||0)/100,0),expected[i]);
  trace.forEach(ce=>near(ce.criteria.reduce((n,ca)=>n+ca.score!*ca.cePercent/100,0),ce.score!));
 });
});
test('weighted medians and modes, exclusions, NP, zero and manual grades',()=>{
 const s=fixture(),subject=s.subjects[1],a=[s.activities[0]];
 for(const mode of ['median','mode'] as const)assert.equal(calculateSubjectMode(subject,a,s.competencies,s.criteria,undefined,mode,new Set(),{mode:'weighted'}).u.finalGrade.score,4);
 const extras=['provisional','exempt','pending'].map((kind,i)=>({...a[0],id:kind,weight:100,qualificationStatus:kind==='provisional'?'provisional' as const:undefined,grades:kind==='provisional'?a[0].grades:kind==='exempt'?{u:{status:'exempt' as const}}:{}}));
 near(calculateSubjectMode(subject,[...a,...extras],s.competencies,s.criteria,undefined,'mean',new Set(),{mode:'weighted'}).u.finalGrade.score,3.2);
 near(calculateSubjectMode(subject,[...a,{...a[0],id:'np',grades:{u:{status:'not_submitted'}}}],s.competencies,s.criteria,undefined,'mean',new Set(),{mode:'weighted'}).u.finalGrade.score,1.6);
 const config:GradeWeighting={mode:'custom',criteria:{a:0,b:1},competencies:{ce1:1,ce2:0}};
 near(calculateSubjectMode(subject,a,s.competencies,s.criteria,undefined,'mean',new Set(),config).u.finalGrade.score,1);
 const old=calculateSubjectMode(subject,a,s.competencies,s.criteria,undefined,'mean');old.u.criteria.a={score:3,qual:'AN',isManual:true};
 near(calculateSubjectMode(subject,[],s.competencies,s.criteria,old,'mean',new Set(),{mode:'weighted'}).u.finalGrade.score,3);
});
test('family settings invalidate cache, survive reload and freeze at closure',()=>{
 let s=fixture();const child=s.subjects[1];near(periodGrades(s,child,'t','mean').u.finalGrade.score,2.25);
 s={...s,subjects:s.subjects.map(x=>x.id==='p'?{...x,periodWeighting:{t:{mode:'weighted'}}}:x)};
 for(const child of s.subjects.slice(1))near(periodGrades(s,child,'t','mean').u.finalGrade.score,3.2);
 near(periodGrades(s,child,'annual','mean').u.finalGrade.score,2.25);
 const closed=closeEvaluation(s,child,'t','Tancament');
 assert.equal(closed.periodSnapshots?.[0].subject.periodWeighting?.t.mode,'weighted');
 const changed={...closed,subjects:closed.subjects.map(x=>x.id==='p'?{...x,periodWeighting:{t:{mode:'equal' as const}}}:x)};
 near(periodGrades(changed,child,'t','mean').u.finalGrade.score,3.2);
 near(periodGrades(changed,changed.subjects[2],'t','mean').u.finalGrade.score,2.25);
 assert.equal(inspectImport(closed).valid,true);
 const reload=normalizeState(JSON.parse(JSON.stringify(closed)));
 assert.equal(periodWeighting(reload,reload.subjects[1],'t').mode,'weighted');
 for(const bad of [{mode:'bad'},{mode:'custom',criteria:{a:-1}},{mode:'custom',competencies:{ce1:NaN}}])assert.equal(inspectImport({...s,subjects:[{...s.subjects[0],periodWeighting:{t:bad}}]}).valid,false);
});
