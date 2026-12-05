import {AppState} from '../types';
import {closedPeriod} from './recoveryModel';
export function localCalendarDate(now=new Date()){
 return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
/** Grace is 15 calendar days after the configured end, never after a manual lock. */
export function defaultEvaluationPeriod(state:AppState,subjectId:string,today=localCalendarDate()):string{
 const open=state.config.terms.filter(t=>!closedPeriod(state,subjectId,t.id));
 const grace=open.filter(t=>t.endDate<today&& (Date.parse(today)-Date.parse(t.endDate))/86400000<=15)
  .sort((a,b)=>b.endDate.localeCompare(a.endDate)||b.startDate.localeCompare(a.startDate));
 if(grace.length)return grace[0].id;
 const current=open.filter(t=>t.startDate<=today&&t.endDate>=today)
  .sort((a,b)=>b.startDate.localeCompare(a.startDate)||a.endDate.localeCompare(b.endDate));
 if(current.length)return current[0].id;
 return closedPeriod(state,subjectId,'annual')?'':'annual';
}
