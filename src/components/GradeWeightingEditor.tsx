import React,{useState} from 'react';
import {AppState,Subject,GradeWeighting,Competency,EvalCriterion} from '../types';
import {periodWeighting,weightingOwner,weightingLabels} from '../utils/gradeWeighting';
type Props={state:AppState;subject:Subject;periodId:string;competencies:Competency[];criteria:EvalCriterion[];onChange:(state:AppState)=>void};
export default function GradeWeightingEditor({state,subject,periodId,competencies,criteria,onChange}:Props){
 const owner=weightingOwner(state,subject),current=periodWeighting(state,subject,periodId);
 const [draft,setDraft]=useState<GradeWeighting>(current);
 const valid=[...Object.values(draft.criteria||{}),...Object.values(draft.competencies||{})].every(n=>Number.isFinite(n)&&n>=0);
 const field=(kind:'criteria'|'competencies',id:string,label:string)=><label className="ds-field" key={id}>{label}<input aria-label={`Pes ${label}`} type="number" min="0" step="any" value={Number.isNaN(draft[kind]?.[id])?'':draft[kind]?.[id]??1} onChange={e=>setDraft({...draft,[kind]:{...draft[kind],[id]:e.target.value===''?NaN:Number(e.target.value)}})}/></label>;
 return <details className="ds-panel"><summary className="cursor-pointer font-semibold">Càlcul CA → CE → nota final · {weightingLabels[current.mode]}</summary><div className="space-y-3 mt-3">
 <p className="text-sm">Configuració d’aquest període, compartida amb {owner.name} i els seus grups fills. Les avaluacions tancades i les notes manuals es conserven.</p>
 <div className="flex flex-wrap gap-2">{Object.entries(weightingLabels).map(([mode,label])=><button type="button" aria-pressed={draft.mode===mode} className={`ds-button ${draft.mode===mode?'ds-primary':''}`} key={mode} onClick={()=>setDraft({...draft,mode:mode as GradeWeighting['mode']})}>{label}</button>)}</div>
 <p className="text-sm">Parts iguals: CA iguals dins de cada CE i CE iguals al final. CA ponderats: pesos efectius dels CA, CE iguals. Tot per pesos: cada CE pesa la suma dels pesos efectius dels seus CA. Els pesos de les evidències continuen sent activitat × CA en tots els modes.</p>
 <p className="text-xs text-slate-600">Els pesos efectius són individuals: no compten provisionals, exempts ni pendents. Una nota manual sense evidències té pes 1 en els modes automàtics. Amb pesos personalitzats, 0 exclou; els altres valors són relatius i no cal que sumin 100. Les CE de pes zero tampoc compten per al límit de CE suspeses.</p>
 {draft.mode==='custom'&&<div className="grid md:grid-cols-2 gap-3">{competencies.map(ce=><section key={ce.id} className="border rounded p-3 space-y-2">{field('competencies',ce.id,ce.key)}<div className="grid grid-cols-2 gap-2">{criteria.filter(c=>c.competencyId===ce.id).map(c=>field('criteria',c.id,c.key))}</div></section>)}</div>}
 {subject.evaluationType==='numeric'&&<p className="text-sm">En assignatures numèriques, això modifica el seguiment competencial. La nota final conserva els percentatges dels ítems numèrics.</p>}
 <button className="ds-button ds-primary" disabled={!valid} onClick={()=>onChange({...state,subjects:state.subjects.map(s=>s.id===owner.id?{...s,periodWeighting:{...s.periodWeighting,[periodId]:draft}}:s)})}>Aplicar al període i als grups relacionats</button>
 </div></details>;
}
