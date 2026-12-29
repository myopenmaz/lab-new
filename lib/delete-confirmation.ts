// The fixed code is a UI confirmation step, never a replacement for role checks.
export const DELETE_CONFIRMATION_CODE='6916';
export function validDeleteCode(value:unknown){return value===DELETE_CONFIRMATION_CODE}
export function requestDeleteCode(label:string){
 if(typeof window==='undefined')return null;
 const entered=window.prompt(`حذف ${label} نهائيًا؟ أدخل رمز التأكيد الثابت ${DELETE_CONFIRMATION_CODE} للمتابعة.`);
 if(entered!==null&&!validDeleteCode(entered))window.alert('رمز التأكيد غير صحيح. لم يتم الحذف.');
 return validDeleteCode(entered)?DELETE_CONFIRMATION_CODE:null;
}
