import type {
  EmploymentContract,
  IncludedAllowanceFlags,
  InsuranceEnrollmentState,
  InsuranceStatus,
  WageType,
  WorkSchedule,
} from '../types/domain'

const CONTRACTS_KEY = 'shiftlog.contracts.v1'
const SCHEDULES_KEY = 'shiftlog.schedules.v1'
const INSURANCES_KEY = 'shiftlog.insurances.v1'

export interface ContractDraft {
  workplaceId: string
  wageType: WageType
  baseAmount: number
  effectiveFrom: string
  effectiveTo: string | null
  dailyStandardMinutes: number | null
  includedAllowances: IncludedAllowanceFlags
  includedAllowanceNotes: string | null
  /** 요일(0=일 ~ 6=토)별 소정근로시간(분). 0이면 해당 요일 미근무 */
  weeklyMinutesByDay: Record<number, number>
}

export interface InsuranceDraft {
  workplaceId: string
  effectiveFrom: string
  nationalPension: InsuranceEnrollmentState
  healthInsurance: InsuranceEnrollmentState
  employmentInsurance: InsuranceEnrollmentState
}

const DEFAULT_CONTRACTS: EmploymentContract[] = [
  {
    id: 'ctr-cafe-2026-11',
    workplaceId: 'wp-cafe-sample',
    wageType: 'hourly',
    baseAmount: 10320,
    effectiveFrom: '2026-11-01',
    effectiveTo: null,
    dailyStandardMinutes: null,
    includedAllowances: {
      weeklyHoliday: false,
      overtime: false,
      night: false,
      holiday: false,
    },
    includedAllowanceNotes: '기본 시급 계약 (예시 목 데이터)',
  },
]

const DEFAULT_SCHEDULES: WorkSchedule[] = [
  { id: 'sch-cafe-1', contractId: 'ctr-cafe-2026-11', weekday: 1, scheduledMinutes: 300 },
  { id: 'sch-cafe-3', contractId: 'ctr-cafe-2026-11', weekday: 3, scheduledMinutes: 300 },
  { id: 'sch-cafe-5', contractId: 'ctr-cafe-2026-11', weekday: 5, scheduledMinutes: 360 },
]

const DEFAULT_INSURANCES: InsuranceStatus[] = [
  {
    id: 'ins-cafe-2026-11',
    workplaceId: 'wp-cafe-sample',
    effectiveFrom: '2026-11-01',
    nationalPension: 'not_enrolled',
    healthInsurance: 'not_enrolled',
    employmentInsurance: 'enrolled',
  },
]

function loadList<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) {
      window.localStorage.setItem(key, JSON.stringify(fallback))
      return fallback
    }
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : fallback
  } catch {
    return fallback
  }
}

function saveList<T>(key: string, data: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // 스토리지 제한 환경 무시
  }
}

export function loadContracts(): EmploymentContract[] {
  return loadList(CONTRACTS_KEY, DEFAULT_CONTRACTS)
}

export function saveContracts(contracts: EmploymentContract[]): void {
  saveList(CONTRACTS_KEY, contracts)
}

export function loadSchedules(): WorkSchedule[] {
  return loadList(SCHEDULES_KEY, DEFAULT_SCHEDULES)
}

export function saveSchedules(schedules: WorkSchedule[]): void {
  saveList(SCHEDULES_KEY, schedules)
}

export function loadInsurances(): InsuranceStatus[] {
  return loadList(INSURANCES_KEY, DEFAULT_INSURANCES)
}

export function saveInsurances(statuses: InsuranceStatus[]): void {
  saveList(INSURANCES_KEY, statuses)
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function buildContractAndSchedules(draft: ContractDraft): {
  contract: EmploymentContract
  schedules: WorkSchedule[]
} {
  const contractId = makeId('ctr')
  const contract: EmploymentContract = {
    id: contractId,
    workplaceId: draft.workplaceId,
    wageType: draft.wageType,
    baseAmount: draft.baseAmount,
    effectiveFrom: draft.effectiveFrom,
    effectiveTo: draft.effectiveTo,
    dailyStandardMinutes: draft.dailyStandardMinutes,
    includedAllowances: draft.includedAllowances,
    includedAllowanceNotes: draft.includedAllowanceNotes,
  }

  const schedules: WorkSchedule[] = Object.entries(draft.weeklyMinutesByDay)
    .map(([dayStr, mins]) => ({
      weekday: Number(dayStr),
      minutes: Math.max(0, Math.round(mins)),
    }))
    .filter((entry) => entry.minutes > 0)
    .map((entry) => ({
      id: makeId('sch'),
      contractId,
      weekday: entry.weekday,
      scheduledMinutes: entry.minutes,
    }))

  return { contract, schedules }
}

export function buildSchedulesForContract(
  contractId: string,
  weeklyMinutesByDay: Record<number, number>,
): WorkSchedule[] {
  return Object.entries(weeklyMinutesByDay)
    .map(([dayStr, mins]) => ({
      weekday: Number(dayStr),
      minutes: Math.max(0, Math.round(mins)),
    }))
    .filter((entry) => entry.minutes > 0)
    .map((entry) => ({
      id: makeId('sch'),
      contractId,
      weekday: entry.weekday,
      scheduledMinutes: entry.minutes,
    }))
}

export function createInsuranceRecord(draft: InsuranceDraft): InsuranceStatus {
  return {
    id: makeId('ins'),
    workplaceId: draft.workplaceId,
    effectiveFrom: draft.effectiveFrom,
    nationalPension: draft.nationalPension,
    healthInsurance: draft.healthInsurance,
    employmentInsurance: draft.employmentInsurance,
  }
}

export const WAGE_TYPE_LABELS: Record<WageType, string> = {
  hourly: '시급제',
  daily: '일급제',
  monthly: '월급제',
}

export const INSURANCE_STATE_LABELS: Record<InsuranceEnrollmentState, string> = {
  enrolled: '가입',
  not_enrolled: '미가입',
  unknown: '모름 (확인 필요)',
}

export const WEEKDAYS_MON_FIRST: { weekday: number; label: string }[] = [
  { weekday: 1, label: '월' },
  { weekday: 2, label: '화' },
  { weekday: 3, label: '수' },
  { weekday: 4, label: '목' },
  { weekday: 5, label: '금' },
  { weekday: 6, label: '토' },
  { weekday: 0, label: '일' },
]
