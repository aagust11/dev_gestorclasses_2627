import {CurricularActivity,QualificationStatus} from '../types';

/** Missing values in older files always mean definitive. */
export function qualificationStatusFor(activity:CurricularActivity,studentId?:string):QualificationStatus {
 return (studentId?activity.grades?.[studentId]?.qualificationStatus:undefined)??activity.qualificationStatus??'definitive';
}

/** A bulk change resets individual overrides, without changing evidence or dates. */
export function setActivityQualificationStatus(activity:CurricularActivity,status:QualificationStatus):CurricularActivity {
 const grades=activity.grades&&Object.fromEntries(Object.entries(activity.grades).map(([id,grade])=>{
  const {qualificationStatus:_,...rest}=grade;return [id,rest];
 }));
 return {...activity,qualificationStatus:status,...(grades?{grades}:{})};
}

export function setStudentQualificationStatus(activity:CurricularActivity,studentId:string,status:QualificationStatus):CurricularActivity {
 return {...activity,grades:{...activity.grades,[studentId]:{...activity.grades?.[studentId],qualificationStatus:status}}};
}
