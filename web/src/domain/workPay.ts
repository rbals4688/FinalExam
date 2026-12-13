import type { EmploymentContract, InsuranceStatus, Workplace, WorkSchedule } from '../types/domain'
import { resolveActiveContract, resolveActiveInsurance } from './contractResolver.ts'

export type DayLog = { planned: number; start: string; end: string; rest: number; holiday: 'auto'|'yes'|'no'; attendance: 'pending'|'worked'|'off'|'absent' }
export type Logs = Record<string, Record<string, DayLog>>
export const emptyDay = (planned = 0): DayLog => ({planned,start:'',end:'',rest:0,holiday:'auto',attendance:'pending'})
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const date = (s:string) => new Date(`${s}T12:00:00`)
export const addDays = (s:string,n:number) => { const d=date(s); d.setDate(d.getDate()+n); return iso(d) }
export const sunday = (s:string) => addDays(s,-date(s).getDay())
export const monthEnd = (m:string) => iso(new Date(Number(m.slice(0,4)),Number(m.slice(5)),0,12))
export const monthWeeks = (m:string) => {const out:string[]=[]; for(let d=sunday(m+'-01');d<=monthEnd(m);d=addDays(d,7))out.push(d);return out}
export const weekdays=['일','월','화','수','목','금','토']
const holidays: Record<string,string> = {'01-01':'신정','02-16':'설 연휴','02-17':'설날','02-18':'설 연휴','03-01':'삼일절','03-02':'대체공휴일','05-01':'노동절','05-05':'어린이날','05-24':'부처님오신날','05-25':'대체공휴일','06-03':'지방선거일','06-06':'현충일','07-17':'제헌절','08-15':'광복절','08-17':'대체공휴일','09-24':'추석 연휴','09-25':'추석','09-26':'추석 연휴','10-03':'개천절','10-05':'대체공휴일','10-09':'한글날','12-25':'성탄절'}
export const holidayName=(d:string)=>d.startsWith('2026-')?holidays[d.slice(5)]||'':''
export function isHoliday(d:string,entry:DayLog|undefined) {return entry?.holiday==='yes'||(entry?.holiday!=='no'&&!!holidayName(d))}
function time(s:string) {if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))return NaN;return Number(s.slice(0,2))*60+Number(s.slice(3))}
export function validateShift(start:string,end:string,rest:number) {
  const a=time(start), b=time(end); if(!Number.isFinite(a)||!Number.isFinite(b)) throw Error('출근·퇴근 시간을 HH:mm 형식으로 입력하세요.')
  const duration=(b-a+1440)%1440; if(duration===0)throw Error('출근과 퇴근 시간이 같을 수 없습니다.')
  if(!Number.isInteger(rest)||rest<0||rest>=duration) throw Error('휴게시간은 전체 근무시간보다 짧은 0 이상의 정수(분)여야 합니다.')
  return {start:a,end:a+duration,minutes:duration-rest}
}
export function basePay(start:string,end:string,rest:number,rate:number) {if(!Number.isFinite(rate)||rate<=0)throw Error('시급 확인 필요'); return Math.round(validateShift(start,end,rest).minutes*rate/60)}
export function scheduleDefault(d:string,contracts:EmploymentContract[],schedules:WorkSchedule[]) {const c=resolveActiveContract(contracts,d);return c?schedules.find(s=>s.contractId===c.id&&s.weekday===date(d).getDay())?.scheduledMinutes??0:0}
export const completeWeek=(days:Record<string,DayLog>,w:string)=>Array.from({length:7},(_,i)=>addDays(w,i)).every(d=>days[d]!==undefined)
export type PaySettings={partTime:boolean;weekPayDay:number;tax:string;pensionBase:string;healthBase:string;employmentBase:string;actual:string;extraDeduction:string}
export const defaultSettings:PaySettings={partTime:false,weekPayDay:6,tax:'',pensionBase:'',healthBase:'',employmentBase:'',actual:'',extraDeduction:'0'}
const round=(n:number)=>Math.round(n)
export function computePay(input:{workplace:Workplace;contracts:EmploymentContract[];insurance:InsuranceStatus[];days:Record<string,DayLog>;start:string;end:string;settings:PaySettings}) {
 const {workplace,contracts,insurance,days,start,end,settings}=input; const reasons=new Set<string>();
 const result={minutes:0,base:0,overtime:0,night:0,holiday:0,weekly:0,paidHoliday:0, gross:0, deduction:null as number|null,net:null as number|null,difference:null as number|null, reasons:[] as string[],pension:null as number|null,health:null as number|null,care:null as number|null,employment:null as number|null};
 if(!start||!end||start>end||end>addDays(start,62)) {return {...result,reasons:['정산기간을 63일 이내로 지정하세요.']}}
 if(start.slice(0,4)!=='2026'||end.slice(0,4)!=='2026')reasons.add('공휴일·보험 자동 계산은 2026년 기준만 지원합니다.')
 if(workplace.scale==='unknown')reasons.add('사업장 규모 확인 필요: 가산수당 미확정')
 const active=(d:string)=>resolveActiveContract(contracts,d)
 const inRange=(d:string)=>d>=start&&d<=end
 const large=workplace.scale==='five_or_more'
 const holidayMinutes:Record<string,number>={}, dailyMinutes:Record<string,number>={}, weekMinutes:Record<string,number>={}
 // Include previous week boundary and prior overnight records for daily/weekly thresholds.
 for(let d=addDays(sunday(start),-1);d<=end;d=addDays(d,1)) {
  const entry=days[d];if(!entry||entry.attendance!=='worked')continue
  const c=active(d);if(!c||c.wageType!=='hourly'||c.baseAmount<=0){if(inRange(d))reasons.add('시급제 계약이 없는 근무: 금액 미반영');continue}
  if(Object.values(c.includedAllowances).some(Boolean))reasons.add('계약에 포함된 수당 여부를 검토하세요. 해당 가산분은 중복 합산하지 않습니다.')
  if(c.baseAmount<10320&&d.startsWith('2026-'))reasons.add('2026년 최저시급 10,320원 미만 계약: 확인 필요')
  try {
   const sh=validateShift(entry.start,entry.end,entry.rest);const breakStart=sh.start+Math.floor(sh.minutes/2);const breakEnd=breakStart+entry.rest;
   if(entry.rest&&((sh.start<360)||(sh.end>1320)))reasons.add('야간 휴게 위치를 알 수 없어 근무 중간 휴게로 추정했습니다.')
   let shiftCount=0;
   for(let m=sh.start;m<sh.end;m++){
    if(m>=breakStart&&m<breakEnd)continue;
    shiftCount++;const actualDate=addDays(d,Math.floor(m/1440)),w=sunday(actualDate);const h=isHoliday(actualDate,days[actualDate])||(date(actualDate).getDay()===settings.weekPayDay&&completeWeek(days,w)&&days[actualDate]?.planned===0);
    dailyMinutes[actualDate]=(dailyMinutes[actualDate]||0)+1;weekMinutes[w]=(weekMinutes[w]||0)+1;
    if(h)holidayMinutes[actualDate]=(holidayMinutes[actualDate]||0)+1;
    if(!inRange(actualDate))continue;
    const r=c.baseAmount/60;result.minutes++;result.base+=r;
    if(large){
     if(h){if(!c.includedAllowances.holiday)result.holiday+=r*(holidayMinutes[actualDate]>480?1:.5)}
     else if((dailyMinutes[actualDate]>480||weekMinutes[w]>2400||(settings.partTime&&shiftCount>entry.planned))&&!c.includedAllowances.overtime)result.overtime+=r*.5;
     if((m%1440>=1320||m%1440<360)&&!c.includedAllowances.night)result.night+=r*.5;
    }
   }
  }catch{if(inRange(d))reasons.add('잘못된 근무기록: 금액 미반영')}
 }
 for(let w=sunday(start);w<=end;w=addDays(w,7)){
  const current=Array.from({length:7},(_,i)=>addDays(w,i)); const payDate=addDays(w,settings.weekPayDay); const covered=current.some(inRange);
  const all=completeWeek(days,w);if(covered&&!all)reasons.add('등록되지 않은 주간 소정근로가 있어 주휴·유급휴일은 일부 미확정입니다.')
  const prev=Array.from({length:4},(_,i)=>addDays(w,-7*i));const full=prev.every(x=>completeWeek(days,x));
  const avg=full?prev.reduce((s,x)=>s+Array.from({length:7},(_,i)=>days[addDays(x,i)].planned).reduce((a,b)=>a+b,0),0)/4:0;
  const c=active(payDate);
  if(inRange(payDate)&&all){
   const scheduled=current.filter(d=>days[d].planned>0);const attended=scheduled.every(d=>days[d].attendance==='worked'||(isHoliday(d,days[d])&&days[d].attendance==='off'&&(large||d.slice(5)==='05-01')));
   if(days[payDate]?.planned>0)reasons.add('지정한 주휴일에 소정근로가 있습니다. 실제 주휴일을 확인하세요.');
   if(!full&&scheduled.length)reasons.add('직전 4주 소정근로 기록 부족: 주휴수당 미확정')
   if(scheduled.some(d=>days[d].attendance==='pending'))reasons.add('미입력 근무일 존재: 주휴수당 미확정')
   if(full&&avg>=900&&attended&&scheduled.length&&days[payDate]?.planned===0&&c?.wageType==='hourly'&&!c.includedAllowances.weeklyHoliday) {
    const changed=current.some(d=>active(d)?.id!==c.id);if(changed)reasons.add('주중 계약 변경: 주휴수당 별도 확인 필요');else result.weekly+=Math.min(480,avg/5)*c.baseAmount/60;
   }
  }
  for(const d of current.filter(inRange)) {const day=days[d];if(!day)continue; const dc=active(d);if(!dc||dc.wageType!=='hourly')continue;
   if(day.planned>0&&day.attendance==='pending')reasons.add('예정 근무 미입력: 현재 기록 기준 급여입니다.')
   if(isHoliday(d,day)&&day.planned>0&&(large||d.slice(5)==='05-01')) {if(!full)reasons.add('유급휴일 조건 확인 필요');else if(avg>=900&&day.attendance!=='absent'&&!dc.includedAllowances.holiday)result.paidHoliday+=day.planned*dc.baseAmount/60;}
  }
 }
 for(const key of ['base','overtime','night','holiday','weekly','paidHoliday'] as const)result[key]=round(result[key]);
 result.gross=result.base+result.overtime+result.night+result.holiday+result.weekly+result.paidHoliday;
 const ins=resolveActiveInsurance(insurance,end); const parse=(s:string)=>s.trim()!==''&&Number.isFinite(Number(s))&&Number(s)>=0?Number(s):null;
 if(!ins||[ins.nationalPension,ins.healthInsurance,ins.employmentInsurance].includes('unknown'))reasons.add('보험 가입 상태 미확정: 실수령액 계산 보류')
 else if(start.slice(0,4)==='2026'&&end.slice(0,4)==='2026') {
  const down=(n:number)=>Math.floor(n/10)*10;
  const p=parse(settings.pensionBase),h=parse(settings.healthBase),e=parse(settings.employmentBase);
  result.pension=ins.nationalPension==='not_enrolled'?0:p===null?null:down(p*.0475);
  result.health=ins.healthInsurance==='not_enrolled'?0:h===null?null:down(h*.03595);
  result.care=result.health===null?null:down(result.health*.1314);
  result.employment=ins.employmentInsurance==='not_enrolled'?0:e===null?null:down(e*.009);
  const tax=parse(settings.tax),extra=parse(settings.extraDeduction);const ds=[result.pension,result.health,result.care,result.employment,tax,extra];
  if(ds.some(x=>x===null))reasons.add('보험 산정기준액 및 소득세·지방소득세 합계를 입력하세요. 미가입 보험은 0원입니다.');
  else {result.deduction=ds.reduce<number>((s,x)=>s+(x??0),0);result.net=result.gross-result.deduction;const actual=parse(settings.actual);if(actual!==null)result.difference=result.net-actual;}
 }
 if(result.minutes===0)reasons.add('저장된 시급제 실제 근무가 없습니다.');
 if(!contracts.some(c=>c.wageType==='hourly'))reasons.add('이번 구현은 시급제 급여 계산만 지원합니다. 일급·월급제는 확인 필요입니다.')
 result.reasons=[...reasons];return result;
}
