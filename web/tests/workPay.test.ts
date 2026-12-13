import test from 'node:test'
import assert from 'node:assert/strict'
import { basePay, validateShift, computePay, emptyDay, addDays, defaultSettings, type DayLog } from '../src/domain/workPay.ts'
import type { EmploymentContract, InsuranceStatus, Workplace } from '../src/types/domain.ts'
const wp:Workplace={id:'test',userId:'test',name:'테스트 카페',scale:'five_or_more',payDayOfMonth:10,settlementStartDay:1,createdAt:'2026-01-01'}
const c:EmploymentContract={id:'c',workplaceId:'test',wageType:'hourly',baseAmount:10320,effectiveFrom:'2026-01-01',effectiveTo:null,dailyStandardMinutes:null,includedAllowances:{weeklyHoliday:false,overtime:false,night:false,holiday:false},includedAllowanceNotes:null}
const ins:InsuranceStatus={id:'i',workplaceId:'test',effectiveFrom:'2026-01-01',nationalPension:'not_enrolled',healthInsurance:'not_enrolled',employmentInsurance:'not_enrolled'}
const worked=(start:string,end:string,rest:number,planned=480):DayLog=>({...emptyDay(planned),start,end,rest,attendance:'worked'})
const calc=(days:Record<string,DayLog>,start='2026-12-01',end='2026-12-31',settings=defaultSettings)=>computePay({workplace:wp,contracts:[c],insurance:[ins],days,start,end,settings})
test('T01 정상: 09:00~18:00, 휴게 60분 → 480분 / 82,560원',()=>{assert.equal(validateShift('09:00','18:00',60).minutes,480);assert.equal(basePay('09:00','18:00',60,10320),82560)})
test('T02 오류: 동일 출퇴근, 휴게 600분 → 거부',()=>{assert.throws(()=>basePay('09:00','18:00',600,10320),/휴게시간/)})
test('T03 경계: 출퇴근 동일 및 잘못된 시간 거부',()=>{assert.throws(()=>validateShift('09:00','09:00',0));assert.throws(()=>validateShift('25:00','18:00',0));assert.throws(()=>validateShift('09:00','18:00',-1))})
test('T04 야간: 22:00~06:00 무휴게 → 480분, 야간가산 41,280원',()=>{const r=calc({'2026-12-07':worked('22:00','06:00',0)});assert.equal(r.base,82560);assert.equal(r.night,41280)})
test('T05 연장: 09:00~19:00 휴게 60분 → 연장 5,160원',()=>{const r=calc({'2026-12-07':worked('09:00','19:00',60)});assert.equal(r.base,92880);assert.equal(r.overtime,5160)})
test('T06 공휴일: 성탄절 8시간 근무 → 휴일가산 41,280원, 유급휴일 미확정',()=>{const r=calc({'2026-12-25':worked('09:00','18:00',60)});assert.equal(r.holiday,41280);assert.equal(r.paidHoliday,0);assert.ok(r.reasons.some(x=>x.includes('유급휴일')))})
test('T07 소정근로 4주 및 개근: 주 20시간 → 주휴 41,280원',()=>{const logs:Record<string,DayLog>={};for(let i=0;i<28;i++){const d=addDays('2026-11-15',i),weekday=i%7;logs[d]=weekday>=1&&weekday<=5?worked('09:00','13:00',0,240):{...emptyDay(),attendance:'off'}}const r=calc(logs,'2026-12-06','2026-12-12');assert.equal(r.weekly,41280);assert.equal(r.base,206400)})
test('T08 비교: 미가입 보험·세금 0원, 입금 80,000원 → 차이 2,560원',()=>{const r=calc({'2026-12-07':worked('09:00','18:00',60)},'2026-12-01','2026-12-31',{...defaultSettings,tax:'0',actual:'80000'});assert.equal(r.net,82560);assert.equal(r.difference,2560)})
test('T09 정보 부족: 세금 미입력 → 실수령액·차이 미확정',()=>{const r=calc({'2026-12-07':worked('09:00','18:00',60)});assert.equal(r.net,null);assert.equal(r.difference,null)})
test('T10 월 경계: 11/30 22:00~12/1 06:00 → 12월에 360분 귀속',()=>{const r=calc({'2026-11-30':worked('22:00','06:00',0)});assert.equal(r.minutes,360);assert.equal(r.base,61920)})
