import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as XLSX from 'xlsx';
import {getInitialState} from '../src/initialState';
import {CurricularActivity,Subject} from '../src/types';
import {normalizeState} from '../src/storage';
import {inspectImport} from '../src/utils/importValidation';
import {combineSharedState} from '../src/utils/sharedEditing';
import {qualificationStatusFor,setActivityQualificationStatus,setStudentQualificationStatus} from '../src/utils/qualificationStatus';
import {getActivityScore,activityGradeLabel,buildActivitiesWorkbook} from '../src/utils/gradeCalculations';
import ActivityGradePage from '../src/components/ActivityGradePage';

const subject:Subject={id:'s',name:'Classe',color:'#123456',isGeneral:false,parentId:null,students:[{id:'u',name:'Alumne Prova'}]};
const activity:CurricularActivity={id:'a',subjectId:'s',code:'A',title:'Activitat',description:'',startDate:'2026-09-01',endDate:'2026-10-01',termId:'t1',status:'auto',weight:1,resources:[],criteriaIds:[],grades:{u:{score:8,comment:'Comentari',evaluatedAt:'2026-10-01T10:00:00Z'}}};
const fixture=()=>({...getInitialState(),subjects:[subject],activities:[structuredClone(activity)],schedule:[],sessionLogs:[]});

test('legacy grades default to definitive; bulk and individual toggles preserve scores and evidence',()=>{
 assert.equal(qualificationStatusFor(activity,'u'),'definitive');
 const provisional=setActivityQualificationStatus(activity,'provisional');
 assert.equal(qualificationStatusFor(provisional,'u'),'provisional');
 assert.equal(qualificationStatusFor(provisional,'future-student'),'provisional');
 assert.deepEqual(provisional.grades,activity.grades);
 const individual=setStudentQualificationStatus(provisional,'u','definitive');
 assert.equal(qualificationStatusFor(individual,'u'),'definitive');
 assert.equal(qualificationStatusFor(individual,'future-student'),'provisional');
 assert.equal(qualificationStatusFor(setActivityQualificationStatus(individual,'provisional'),'u'),'provisional');
 assert.equal(getActivityScore(provisional,'u',subject),getActivityScore(activity,'u',subject));
 assert.equal(activity.grades!.u.qualificationStatus,undefined);
});

test('status survives JSON normalization, rejects invalid imports and merges with concurrent grade edits',()=>{
 const base=fixture(),local=structuredClone(base),remote=structuredClone(base);
 local.activities=[setStudentQualificationStatus(setActivityQualificationStatus(activity,'provisional'),'u','definitive')];
 const roundtrip=normalizeState(JSON.parse(JSON.stringify(local)));
 assert.equal(qualificationStatusFor(roundtrip.activities![0]),'provisional');
 assert.equal(qualificationStatusFor(roundtrip.activities![0],'u'),'definitive');
 remote.activities[0].grades!.u.score=9;
 const merged=combineSharedState(base,local,remote);
 assert.equal(merged.activities![0].grades!.u.score,9);
 assert.equal(qualificationStatusFor(merged.activities![0]),'provisional');
 assert.equal(inspectImport({...local,activities:[{...activity,qualificationStatus:'invalid'}]}).valid,false);
 assert.equal(inspectImport({...local,activities:[{...activity,grades:{u:{qualificationStatus:true}}}]}).valid,false);
});

test('provisional marking appears in shared result labels, Excel and accessible grading toggles',()=>{
 const a=setActivityQualificationStatus(activity,'provisional');
 assert.match(activityGradeLabel(a,'u',subject),/Provisional$/);
 assert.equal(activityGradeLabel(a,'missing',subject),'Pendent');
 const wb=buildActivitiesWorkbook(subject,[a],[],subject.students);
 assert.match(JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1})),/Provisional/);
 const html=renderToStaticMarkup(React.createElement(ActivityGradePage,{state:fixture(),activity:a,subject,onChange:()=>{},onBack:()=>{}}));
 assert.match(html,/role="switch" aria-checked="true" aria-label="Qualificacions provisionals de tota l’activitat"/);
 assert.match(html,/aria-label="Qualificació provisional de Alumne Prova"/);
 assert.match(activityGradeLabel({...a,grades:{u:{status:'not_submitted'}}},'u',subject),/^NP · Provisional$/);
 assert.equal(activityGradeLabel({...a,grades:{u:{status:'exempt'}}},'u',subject),'Exempt');
});
