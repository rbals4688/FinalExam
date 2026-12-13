/** PRD 1.3 / F-03: 지원하는 급여 유형 */
export type WageType = 'hourly' | 'daily' | 'monthly'

/** PRD F-02: 사업장 규모 구분 (상시근로자 5인 미만 / 5인 이상 등 후속 규칙 판단용) */
export type WorkplaceScale = 'under_5' | 'five_or_more' | 'unknown'

/** PRD F-08: 4대보험 가입 상태 ('모름'을 0원으로 자동 치환하지 않음) */
export type InsuranceEnrollmentState = 'enrolled' | 'not_enrolled' | 'unknown'

/** PRD 8.4: 계산 엔진 상태 구분 (미확정을 0원으로 치환하지 않음) */
export type CalculationStatus =
  | 'completed'
  | 'estimated'
  | 'incomplete'
  | 'zero_applicable'

/** PRD F-04: 출퇴근 타이머 진행 상태 */
export type WorkRecordStatus = 'working' | 'on_break' | 'completed' | 'manual'

export interface Workplace {
  id: string
  userId: string
  name: string
  scale: WorkplaceScale
  payDayOfMonth: number | null
  settlementStartDay: number | null
  createdAt: string
}

export interface IncludedAllowanceFlags {
  weeklyHoliday: boolean
  overtime: boolean
  night: boolean
  holiday: boolean
}

export interface EmploymentContract {
  id: string
  workplaceId: string
  wageType: WageType
  baseAmount: number
  effectiveFrom: string
  effectiveTo: string | null
  dailyStandardMinutes: number | null
  includedAllowances: IncludedAllowanceFlags
  includedAllowanceNotes: string | null
}

export interface WorkSchedule {
  id: string
  contractId: string
  weekday: number
  scheduledMinutes: number
}

export interface BreakRecord {
  id: string
  workRecordId: string
  startAt: string
  endAt: string | null
}

export interface WorkRecord {
  id: string
  workplaceId: string
  workDate: string
  clockInAt: string
  clockOutAt: string | null
  status: WorkRecordStatus
  breaks: BreakRecord[]
}

export interface InsuranceStatus {
  id: string
  workplaceId: string
  effectiveFrom: string
  nationalPension: InsuranceEnrollmentState
  healthInsurance: InsuranceEnrollmentState
  employmentInsurance: InsuranceEnrollmentState
}

export interface PayPeriod {
  id: string
  workplaceId: string
  startDate: string
  endDate: string
  paymentDate: string | null
}

export interface CalculationRuleRef {
  id: string
  ruleVersion: string
  effectiveFrom: string
  effectiveTo: string | null
  sourceName: string
}

export interface PayrollCalculation {
  id: string
  payPeriodId: string
  contractId: string
  ruleVersion: string
  status: CalculationStatus
  grossPay: number | null
  deductionTotal: number | null
  expectedNetPay: number | null
  unresolvedReasons: string[]
}

export interface ActualPayment {
  id: string
  payPeriodId: string
  paidAmount: number
  paidDate: string
}
