import {useState} from 'react';
import {AppState} from '../types';
import {defaultEvaluationPeriod} from '../utils/defaultEvaluationPeriod';
export function useEvaluationPeriod(state:AppState,subjectId:string,annualId='annual'){
 const [choice,setChoice]=useState<{subjectId:string;period:string}|null>(null);
 const automatic=defaultEvaluationPeriod(state,subjectId);
 const selected=choice?.subjectId===subjectId&&(choice.period===annualId||state.config.terms.some(t=>t.id===choice.period))?choice.period:automatic==='annual'?annualId:automatic;
 return [selected,(period:string)=>setChoice({subjectId,period})] as const;
}
