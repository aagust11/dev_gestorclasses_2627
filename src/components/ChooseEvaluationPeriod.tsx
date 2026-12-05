import React from 'react';
import {AppState,Subject} from '../types';
export default function ChooseEvaluationPeriod({state,subjects,subjectId,onSubject,onPeriod,annualId='annual'}:{state:AppState;subjects:Subject[];subjectId:string;onSubject:(id:string)=>void;onPeriod:(id:string)=>void;annualId?:string}){
 return <section className="ds-panel space-y-3"><p>No hi ha cap període obert per mostrar automàticament. Pots consultar una avaluació tancada seleccionant-la.</p><label className="ds-field">Assignatura<select value={subjectId} onChange={e=>onSubject(e.target.value)}>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="ds-field">Període<select value="" onChange={e=>onPeriod(e.target.value)}><option value="" disabled>Selecciona un període…</option>{state.config.terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}<option value={annualId}>Curs complet</option></select></label></section>;
}
