import type {
  ActualPayment,
  CalculationStatus,
  EmploymentContract,
  InsuranceStatus,
  PayPeriod,
  WorkRecord,
  WorkSchedule,
  Workplace,
} from '../types/domain'
import {
  collectContractAndInsuranceGaps,
  resolveActiveContract,
} from './contractResolver'

/**
 * PRD 8.4: 계산 엔진 입력 모델
 * UI 및 DB 계층과 분리된 순수 도메인 경계입니다.
 */
export interface PayrollPipelineInput {
  workplace: Workplace
  payPeriod: PayPeriod
  contracts: EmploymentContract[]
  schedules: WorkSchedule[]
  workRecords: WorkRecord[]
  insuranceStatus: InsuranceStatus | null
  actualPayment: ActualPayment | null
}

/**
 * PRD 8.4 & F-10: 계산 결과 및 근거 출력 경계
 * 공식 기준 및 테스트 케이스 확정 전까지 임의 산식으로 금액을 산출하지 않고
 * 'incomplete' 상태와 확인 필요 사유를 반환합니다.
 */
export interface PayrollPipelineResult {
  status: CalculationStatus
  grossPay: number | null
  deductionTotal: number | null
  expectedNetPay: number | null
  paymentDifference: number | null
  unresolvedReasons: string[]
}

export function evaluatePayrollBoundary(
  input: PayrollPipelineInput,
): PayrollPipelineResult {
  const activeContract = resolveActiveContract(
    input.contracts,
    input.payPeriod.endDate,
  )

  const unresolvedReasons: string[] = [
    '급여·수당·4대보험 계산 엔진은 공식 기준 및 검증 테스트 확정 후 구현됩니다.',
  ]

  if (input.workplace.scale === 'unknown') {
    unresolvedReasons.push('사업장 상시근로자 규모(5인 미만/이상) 확인 필요')
  }

  unresolvedReasons.push(
    ...collectContractAndInsuranceGaps({
      contract: activeContract,
      schedules: input.schedules,
      insuranceStatus: input.insuranceStatus,
    }),
  )

  return {
    status: 'incomplete',
    grossPay: null,
    deductionTotal: null,
    expectedNetPay: null,
    paymentDifference: null,
    unresolvedReasons,
  }
}
