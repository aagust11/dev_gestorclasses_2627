import React,{useState} from 'react';
import {CurricularActivity,Subject,EvalCriterion} from '../types';
import {activityDistribution} from '../utils/activityDistribution';
import {GradeBadge} from './GradeControls';

export default function ActivityGradeSummary({activity,subject,criteria}:{activity:CurricularActivity;subject:Subject;criteria:EvalCriterion[]}){
 const [open,setOpen]=useState(false),[byCriterion,setByCriterion]=useState(false);
 const rows=open?activityDistribution(activity,subject,criteria):[];
 const completion=activity.assessmentType==='completion';
 return <section className="mt-3 border-t border-slate-200 pt-2"><button type="button" className="ds-button text-sm" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'▾':'▸'} Resum de notes</button>{open&&<div className="mt-3 space-y-2">
  {!completion&&rows.length>1&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={byCriterion} onChange={e=>setByCriterion(e.target.checked)}/>Veure per criteri / aspecte</label>}
  <div className="overflow-x-auto"><table className="grade-table"><thead><tr><th>Àmbit</th><th>Avaluades / alumnes</th>{(completion?['Fet','No fet']:['NA','AS','AN','AE']).map(q=><th key={q}><GradeBadge qual={q}/></th>)}<th>{completion?'NP':'NP (inclosos en NA)'}</th><th>Sense completar</th><th>Provisionals</th><th>Exempts</th></tr></thead><tbody>{rows.filter((_,i)=>i===0||byCriterion).map(row=><tr key={row.id}><th className="text-left">{row.label}</th><td>{row.evaluated} / {row.total}</td>{(completion?[row.done,row.notDone]:[row.counts.NA,row.counts.AS,row.counts.AN,row.counts.AE]).map((n,i)=><td key={i}><b>{n}</b><span className="block text-xs text-slate-500">{row.evaluated?(100*n/row.evaluated).toFixed(1)+'%':'—'}</span></td>)}<td>{row.np}</td><td>{row.pending}</td><td>{row.provisional}</td><td>{row.exempt}</td></tr>)}</tbody></table></div>
  <p className="text-xs text-slate-500">Tota la classe, independentment de la cerca. Percentatges sobre les qualificacions definitives avaluades de cada fila. Les provisionals i els exempts no hi entren. El global requereix tots els criteris i aspectes qualificats.{!completion&&' NP compta com a 0 i s’inclou en NA. S’utilitzen els llindars de l’assignatura i les recuperacions vigents.'}</p>
 </div>}</section>;
}
