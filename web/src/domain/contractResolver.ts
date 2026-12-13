import type {
  EmploymentContract,
  InsuranceStatus,
  WorkSchedule,
} from '../types/domain'

/**
 * 특정 기준일(YYYY-MM-DD)에 유효한 근로계약 버전을 찾습니다.
 * 적용 기간이 겹치면 시작일(effectiveFrom)이 가장 최신인 계약을 우선합니다.
 */
export function resolveActiveContract(
  contracts: EmploymentContract[],
  targetDate: string,
): EmploymentContract | null {
  const matching = contracts.filter((c) => {
    const startsOk = c.effectiveFrom <= targetDate
    const endsOk = c.effectiveTo === null || c.effectiveTo >= targetDate
    return startsOk && endsOk
  })

  if (matching.length === 0) return null

  return [...matching].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  )[0]
}

/**
 * 특정 기준일에 유효한 4대보험 상태 버전을 찾습니다.
 */
export function resolveActiveInsurance(
  statuses: InsuranceStatus[],
  targetDate: string,
): InsuranceStatus | null {
  const matching = statuses.filter((s) => s.effectiveFrom <= targetDate)
  if (matching.length === 0) return null

  return [...matching].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  )[0]
}

/**
 * 계약에 연결된 주간 소정근로 총 분(minutes)과 근무일 수를 계산합니다.
 */
export function summarizeWeeklySchedule(
  schedules: WorkSchedule[],
  contractId: string,
): { totalMinutes: number; scheduledDays: number } {
  const forContract = schedules.filter(
    (s) => s.contractId === contractId && s.scheduledMinutes > 0,
  )
  const totalMinutes = forContract.reduce(
    (sum, s) => sum + s.scheduledMinutes,
    0,
  )
  return {
    totalMinutes,
    scheduledDays: forContract.length,
  }
}

/**
 * F-03 / F-08: 계약, 주간 소정근로, 4대보험에서 누락·미확정 항목을 점검합니다.
 * 필수 조건이 빠진 항목은 완료 상태로 표시하지 않고 확인 필요 사유를 반환합니다.
 */
export function collectContractAndInsuranceGaps(params: {
  contract: EmploymentContract | null
  schedules: WorkSchedule[]
  insuranceStatus: InsuranceStatus | null
}): string[] {
  const reasons: string[] = []
  const { contract, schedules, insuranceStatus } = params

  if (!contract) {
    reasons.push('적용 가능한 근로계약 정보 없음')
    return reasons
  }

  if (contract.baseAmount <= 0) {
    reasons.push('계약 급여 금액(0원 초과) 입력 필요')
  }

  if (contract.wageType === 'daily' && !contract.dailyStandardMinutes) {
    reasons.push('일급제 1일 기준 근로시간 입력 필요')
  }

  const { totalMinutes } = summarizeWeeklySchedule(schedules, contract.id)
  if (totalMinutes <= 0) {
    reasons.push('주간 소정근로일·시간 미입력 (주휴수당 조건 판단 불가)')
  }

  if (!insuranceStatus) {
    reasons.push('4대보험 가입 상태 미입력 (0원 공제로 간주하지 않음)')
  } else {
    const unknownInsurances: string[] = []
    if (insuranceStatus.nationalPension === 'unknown') {
      unknownInsurances.push('국민연금')
    }
    if (insuranceStatus.healthInsurance === 'unknown') {
      unknownInsurances.push('건강보험')
    }
    if (insuranceStatus.employmentInsurance === 'unknown') {
      unknownInsurances.push('고용보험')
    }
    if (unknownInsurances.length > 0) {
      reasons.push(
        `4대보험 가입 여부 미확정(${unknownInsurances.join(', ')}): 확인 필요`,
      )
    }
  }

  return reasons
}
