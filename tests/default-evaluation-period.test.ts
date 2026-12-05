import test from 'node:test';
import assert from 'node:assert/strict';
import {getInitialState} from '../src/initialState';
import {defaultEvaluationPeriod} from '../src/utils/defaultEvaluationPeriod';
import {PeriodSnapshot} from '../src/types';
function fixture(){const s=getInitialState();s.periodSnapshots=[];s.config.terms=[{id:'pre',name:'Pre',startDate:'2026-09-01',endDate:'2026-10-15',isPreassessment:true,parentTermId:'t1'},{id:'t1',name:'T1',startDate:'2026-09-01',endDate:'2026-12-20'},{id:'t2',name:'T2',startDate:'2026-12-21',endDate:'2027-03-20'}];return s;}
const close=(periodId:string,subjectId='s')=>({id:periodId,periodId,subjectId,action:'close',at:'2026-10-15T12:00:00Z'} as PeriodSnapshot);
test('current period, preassessment overlap and inclusive fifteen-day grace',()=>{
 const s=fixture();
 for(const [date,id] of [['2026-09-10','pre'],['2026-10-15','pre'],['2026-10-30','pre'],['2026-10-31','t1'],['2026-12-20','t1'],['2027-01-04','t1'],['2027-01-05','t2']])assert.equal(defaultEvaluationPeriod(s,'s',date),id,date);
});
test('closed periods are skipped even during grace; closure is subject-specific and reopening restores eligibility',()=>{
 const s=fixture();s.periodSnapshots=[close('pre')];
 assert.equal(defaultEvaluationPeriod(s,'s','2026-10-20'),'t1');
 assert.equal(defaultEvaluationPeriod(s,'other','2026-10-20'),'pre');
 s.periodSnapshots.push({...close('pre'),id:'reopen',action:'reopen',at:'2026-10-16T12:00:00Z'});
 assert.equal(defaultEvaluationPeriod(s,'s','2026-10-20'),'pre');
});
test('calendar day grace works across DST; no automatic opening of closed annual',()=>{
 const s=fixture();s.config.terms[0].endDate='2026-10-20';
 assert.equal(defaultEvaluationPeriod(s,'s','2026-11-04'),'pre');assert.equal(defaultEvaluationPeriod(s,'s','2026-11-05'),'t1');
 s.periodSnapshots=['pre','t1','t2','annual'].map(id=>close(id));assert.equal(defaultEvaluationPeriod(s,'s','2027-04-20'),'');
 assert.equal(defaultEvaluationPeriod({...s,periodSnapshots:[]},'s','2027-04-20'),'annual');
});
