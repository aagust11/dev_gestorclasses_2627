import test from 'node:test';
import assert from 'node:assert/strict';
import {buildActivityStudentsPdf,studentActivityRows,ActivityPdfInput} from '../src/utils/activityStudentPdf';
const input:ActivityPdfInput={subject:{id:'s',name:'Tecnologia · 3r ESO',color:'#123456',isGeneral:false,parentId:null,students:[{id:'b',name:'Berta Prova'},{id:'a',name:'Àlex Prova'},{id:'c',name:'Carla Prova'}]},periodName:'Primer trimestre',teacher:{fullName:'Docent de prova',email:'docent@example.org'},criteria:[{id:'ca',competencyId:'ce',key:'CA1',description:''}],activities:[{id:'a',code:'A1',subjectId:'s',title:'Forces i estructures',description:'',startDate:'2026-09-01',endDate:'2026-10-01',termId:'t1',status:'auto',weight:2,resources:[],criteriaIds:['x','y'],criteriaReferences:{x:'ca',y:'ca'},criteriaCustomLabels:{x:'P1: Identificació dels esforços',y:'P2: Justificació de la solució'},criteriaMaxScores:{x:10,y:4},grades:{a:{qualificationStatus:'provisional',criteriaGrades:{x:{rawScore:8},y:{competencialScore:'AS'}},comment:'Explica bé els esforços. Cal justificar amb més detall la proposta.'},b:{status:'not_submitted'},c:{status:'exempt'}},gradingComment:'Correcció del projecte i retorn per a la següent activitat.'}]};
test('activity PDF preserves raw and normalized results, NP, exemption and repeated criteria',()=>{
 const rows=studentActivityRows(input,input.activities[0],'a');assert.equal(rows.length,2);assert.equal(rows[0][1],'8 / 10');assert.equal(rows[0][2],'3,2');
 assert.equal(studentActivityRows(input,input.activities[0],'b')[0][3],'NP');
 assert.equal(studentActivityRows(input,input.activities[0],'c')[0][3],'Exempt');
});
test('duplex PDF starts every pupil on an odd page and inserts only necessary blank separators',async()=>{
 const result=await buildActivityStudentsPdf(input);
 assert.deepEqual(result.starts.map(x=>x.id),['a','b','c']);assert.deepEqual(result.starts.map(x=>x.page),[1,3,5]);
 assert.deepEqual(result.blankPages,[2,4]);assert.equal(result.pages,5);assert.ok(result.blob.size>1000);
 // Long reports exercise automatic table/paragraph page breaks.
 const long={...input,activities:Array.from({length:10},(_,i)=>({...input.activities[0],id:'a'+i,code:'A'+i,title:'Activitat detallada '+i,gradingComment:'Observacions de seguiment. '.repeat(30)}))};
 const multiple=await buildActivityStudentsPdf(long);
 assert.ok(multiple.pages>5);assert.ok(multiple.starts.every(x=>x.page%2===1));
 assert.ok(multiple.blankPages.every(x=>x%2===0));
 const {writeFile}=await import('node:fs/promises');
 await writeFile('/tmp/aula-duplex-sample.pdf',new Uint8Array(await result.blob.arrayBuffer()));
 await writeFile('/tmp/aula-duplex-long.pdf',new Uint8Array(await multiple.blob.arrayBuffer()));
});
