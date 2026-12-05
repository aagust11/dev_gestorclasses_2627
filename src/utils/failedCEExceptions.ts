import {AppState} from '../types';
import {closedPeriod} from './recoveryModel';

export function failedCEExceptionIds(state:AppState,subjectId:string,periodId:string):ReadonlySet<string>{
 return new Set(Object.entries(state.failedCEExceptions?.[subjectId]?.[periodId]||{}).filter(([,enabled])=>enabled).map(([id])=>id));
}

/** Restore a live calculated final grade, preserving manual criterion/competency evidence. */
export function setFailedCEException(state:AppState,subjectId:string,periodId:string,studentId:string,enabled:boolean):AppState{
 if(closedPeriod(state,subjectId,periodId))throw new Error('Cal reobrir el període abans de modificar aquesta excepció.');
 return {...state,failedCEExceptions:{...state.failedCEExceptions,[subjectId]:{...state.failedCEExceptions?.[subjectId],[periodId]:{...state.failedCEExceptions?.[subjectId]?.[periodId],[studentId]:enabled}}},
  termGradesRecords:state.termGradesRecords?.map(record=>record.subjectId===subjectId&&record.periodId===periodId&&record.students[studentId]?{...record,students:{...record.students,[studentId]:{...record.students[studentId],finalGrade:{...record.students[studentId].finalGrade,isManual:false}}}}:record)};
}

/** Clearing a period also restores the configured automatic failure rule. */
export function clearPeriodGrades(state:AppState,subjectId:string,periodId:string):AppState{
 if(closedPeriod(state,subjectId,periodId))throw new Error('Cal reobrir el període abans d’esborrar les notes.');
 const exceptions={...state.failedCEExceptions};
 if(exceptions[subjectId]){exceptions[subjectId]={...exceptions[subjectId]};delete exceptions[subjectId][periodId];if(!Object.keys(exceptions[subjectId]).length)delete exceptions[subjectId];}
 return {...state,failedCEExceptions:exceptions,termGradesRecords:[...(state.termGradesRecords||[]).filter(r=>r.subjectId!==subjectId||r.periodId!==periodId),...(['mean','median','mode'] as const).map(method=>({id:`${subjectId}_${periodId}_${method}`,subjectId,periodId,calculationMode:method,students:{},cleared:true}))]};
}
