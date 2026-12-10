import test from 'node:test';
import assert from 'node:assert/strict';
import {activityDistribution} from '../src/utils/activityDistribution';
import {Subject,CurricularActivity} from '../src/types';
const subject:Subject={id:'s',name:'Classe',color:'#123456',isGeneral:false,parentId:null,students:['a','b','c','d','e','f'].map(id=>({id,name:id}))};
const activity:CurricularActivity={id:'x',subjectId:'s',code:'X',title:'Prova',description:'',resources:[],status:'auto',termId:'t',startDate:'2026-09-01',endDate:'2026-10-01',weight:1,criteriaIds:['ca','ca-repeat'],criteriaReferences:{'ca-repeat':'ca'},criteriaCustomLabels:{'ca-repeat':'P2'},criteriaGradingType:{ca:'numeric','ca-repeat':'numeric'},criteriaMaxScores:{ca:10,'ca-repeat':10},grades:{a:{criteriaGrades:{ca:{rawScore:10},'ca-repeat':{rawScore:10}}},b:{status:'not_submitted'},c:{status:'exempt'},d:{qualificationStatus:'provisional',criteriaGrades:{ca:{rawScore:10}}},e:{criteriaGrades:{ca:{rawScore:5}}}}};
test('Distribution separates provisional, exempt, partial and NP; repeated criteria remain separate',()=>{
 const rows=activityDistribution(activity,subject,[]),g=rows[0];
 assert.equal(rows.length,3);assert.equal(rows[2].label,'P2');
 assert.equal(g.evaluated,2);assert.equal(g.counts.AE,1);assert.equal(g.counts.NA,1);assert.equal(g.np,1);
 assert.equal(g.exempt,1);assert.equal(g.provisional,1);assert.equal(g.pending,2);
 assert.equal(rows[1].evaluated,3);assert.equal(rows[2].evaluated,2);
 assert.equal(rows[1].counts.AS,1);
});
test('Distribution uses configured thresholds and updates without modifying evidence',()=>{
 const before=JSON.stringify(activity);
 const configured={...subject,compSettings:{values:{NA:0,AS:2,AN:3,AE:4},thresholds:{AS:2.5,AN:3,AE:4},maxFailedCompetencies:0}};
 assert.equal(activityDistribution(activity,configured,[])[1].counts.NA,2);
 assert.equal(JSON.stringify(activity),before);
 const changed=structuredClone(activity);changed.grades!.e.criteriaGrades!['ca-repeat']={rawScore:5};
 assert.equal(activityDistribution(changed,subject,[])[0].evaluated,3);
});
test('Completion activities show done and not done without academic levels',()=>{
 const a={...activity,assessmentType:'completion' as const,grades:{a:{completion:'done' as const},b:{completion:'not_done' as const},c:{status:'exempt' as const},d:{status:'not_submitted' as const}}};
 const rows=activityDistribution(a,subject,[]);assert.equal(rows.length,1);
 assert.equal(rows[0].done,1);assert.equal(rows[0].notDone,1);assert.equal(rows[0].np,1);assert.equal(rows[0].evaluated,3);
 assert.deepEqual(rows[0].counts,{NA:0,AS:0,AN:0,AE:0});
});
