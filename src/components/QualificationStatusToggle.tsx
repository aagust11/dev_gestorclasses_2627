import React from 'react';
import {QualificationStatus} from '../types';

export default function QualificationStatusToggle({value,onChange,label}:{value:QualificationStatus;onChange:(value:QualificationStatus)=>void;label:string}){
 const provisional=value==='provisional';
 return <button type="button" role="switch" aria-checked={provisional} aria-label={label} onClick={()=>onChange(provisional?'definitive':'provisional')} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${provisional?'bg-amber-100 text-amber-900 border-amber-400':'bg-slate-100 text-slate-700 border-slate-300'}`}>
  <span aria-hidden="true" className={`flex w-7 rounded-full p-0.5 ${provisional?'justify-end bg-amber-500':'justify-start bg-slate-400'}`}><span className="w-3 h-3 rounded-full bg-white"/></span>
  {provisional?'Provisional':'Definitiva'}
 </button>;
}
