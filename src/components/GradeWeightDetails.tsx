import {GradeWeighting} from '../types';
import {weightingLabels} from '../utils/gradeWeighting';
import React,{useState} from 'react';
import {Subject,CurricularActivity,EvalCriterion,Competency,TermStudentGrades,CalculationMode} from '../types';
import {gradeWeightTrace} from '../utils/gradeWeightTrace';
const n=(x:number|null|undefined)=>x==null?'—':new Intl.NumberFormat('ca',{maximumFractionDigits:2}).format(x);
type Props={weighting?:GradeWeighting;subject:Subject;activities:CurricularActivity[];criteria:EvalCriterion[];competencies:Competency[];grades:Record<string,TermStudentGrades>;method:CalculationMode;studentId?:string;periodName:string;locked?:boolean};
export default function GradeWeightDetails(props:Props){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState('');
 const studentId=props.studentId||(props.subject.students.some(s=>s.id===selected)?selected:undefined);
 const grade=studentId?props.grades[studentId]:undefined;
 const trace=open?gradeWeightTrace(props.subject,props.activities,props.criteria,props.competencies,studentId,grade,props.weighting):[];
 return <details className="ds-panel" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary className="cursor-pointer font-semibold">Pesos i origen de la qualificació · CA i CE</summary>
  {open&&<div className="space-y-3 mt-3">
   <p className="text-sm">{props.periodName}{props.locked?' · Dades conservades en tancar l’avaluació':''}. Pes d’una evidència = pes de l’activitat × pes del CA dins de l’activitat. Si un CA apareix més d’una vegada, cada aparició té el seu pes.</p>
   {!props.studentId&&<label className="ds-field">Detall dels pesos<select aria-label="Alumne per consultar els pesos" value={studentId||''} onChange={e=>setSelected(e.target.value)}><option value="">Distribució configurada (sense exclusions individuals)</option>{props.subject.students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
   <p className="text-sm text-slate-600">{studentId?'Pesos efectius d’aquest alumne: les provisionals, pendents, exemptes i evidències de pes zero queden fora.':'Selecciona un alumne per veure les activitats que realment han computat i les seves exclusions.'} Distribució: {weightingLabels[props.weighting?.mode||'equal']}. Els percentatges mostren els pesos relatius aplicats a cada nivell.</p>
   {props.subject.evaluationType==='numeric'&&<p className="text-sm text-amber-800">Assignatura numèrica: aquests CA i CE són seguiment competencial. La nota final es construeix amb els ítems numèrics i els seus percentatges.</p>}
   {props.method!=='mean'&&<p className="text-sm text-amber-800">En mediana i moda, els percentatges expressen pesos relatius, no aportacions que es puguin sumar per obtenir la nota.</p>}
   {grade?.finalGrade.isManual&&<p className="text-sm text-amber-800">La nota final és manual: substitueix el resultat de les CE.</p>}
   {grade?.finalGrade.autoFailed&&<p className="text-sm text-rose-700">El nivell final és NA per la regla de CE suspeses, encara que la puntuació calculada sigui superior.</p>}
   {studentId&&!grade&&<p className="text-sm text-amber-800">No hi ha resum vigent per a aquest alumne. El detall de les evidències es mostra, però no hi ha pesos de CA/CE en un resultat final.</p>}
   {trace.map(ce=><details key={ce.competency.id} className="border rounded">
    <summary className="cursor-pointer bg-slate-100 p-2"><strong>{ce.competency.key}</strong> · {ce.activityCount} activitats vinculades{studentId&&` · ${ce.contributingActivities} amb evidències computables`}{ce.finalPercent!==null&&` · ${n(ce.finalPercent)}% entre CE`}{ce.manual&&' · CE manual'}</summary>
    <div className="p-2 space-y-3"><p className="text-xs text-slate-600">{ce.competency.description}</p>{ce.manual&&<p className="text-sm text-amber-800">Aquesta CE té nota manual: els CA es mostren com a evidència, però no determinen la nota de la CE.</p>}
    {ce.criteria.map(c=><details key={c.criterion.id} className="border-l-2 border-slate-400 pl-2">
     <summary className="cursor-pointer text-sm"><strong>{c.criterion.key}</strong> · {c.activityCount} activitats · {c.rows.length} aparicions · Σ pesos {n(c.totalWeight)} · {n(c.cePercent)}% dins de la CE{c.manual?' · CA manual':''}{studentId&&c.score!=null?` · Nota ${n(c.score)}/4`:''}</summary>
     <p className="text-xs text-slate-500 my-2">{c.criterion.description}</p>{c.manual&&<p className="text-sm text-amber-800">El CA té una nota manual: les activitats no determinen la seva nota actual.</p>}
     <div className="overflow-x-auto"><table className="w-full text-xs text-left"><thead><tr>{['Activitat / aspecte','Lliurament','Pes activitat','Pes CA','Producte','% dins CA',...(studentId?['Nota /4']:[]),'Estat'].map(h=><th className="p-2 border-b" key={h}>{h}</th>)}</tr></thead><tbody>{c.rows.map(r=><tr key={r.activityId+':'+r.index} className={r.included?'even:bg-slate-50':'text-slate-500 bg-amber-50'}><td className="p-2">{r.code} · {r.title}<small className="block">{r.label}</small></td><td className="p-2">{r.date}</td><td className="p-2">{n(r.activityWeight)}</td><td className="p-2">{n(r.criterionWeight)}</td><td className="p-2">{n(r.weight)}</td><td className="p-2">{n(r.percent)}%</td>{studentId&&<td className="p-2">{n(r.score)}</td>}<td className="p-2">{r.reason}</td></tr>)}</tbody></table></div>{!c.rows.length&&<p className="text-xs py-2">Cap activitat vinculada en aquest període.</p>}
    </details>)}</div>
   </details>)}
   {!trace.length&&<p className="text-sm">No hi ha competències configurades.</p>}
  </div>}
 </details>;
}
