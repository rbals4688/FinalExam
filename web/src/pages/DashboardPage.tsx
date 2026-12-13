import {
  resolveActiveContract,
  resolveActiveInsurance,
  summarizeWeeklySchedule,
} from '../domain/contractResolver'
import {
  INSURANCE_STATE_LABELS,
  WAGE_TYPE_LABELS,
} from '../services/contractStore'
import { WORKPLACE_SCALE_LABELS } from '../services/workplaceStore'
import type {
  EmploymentContract,
  InsuranceStatus,
  WorkSchedule,
  Workplace,
} from '../types/domain'

export type NavSectionId = 'dashboard' | 'workplace' | 'contract' | 'worklog' | 'payroll'

interface DashboardPageProps {
  workplaces: Workplace[]
  activeWorkplace: Workplace | null
  contracts: EmploymentContract[]
  schedules: WorkSchedule[]
  insuranceStatuses: InsuranceStatus[]
  onSelectWorkplace: (id: string) => void
  onNavigate: (section: NavSectionId) => void
}

function formatDay(day: number | null): string {
  return day ? `매월 ${day}일` : '미설정'
}

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function DashboardPage({
  workplaces,
  activeWorkplace,
  contracts,
  schedules,
  insuranceStatuses,
  onSelectWorkplace,
  onNavigate,
}: DashboardPageProps) {
  const today = todayIso()
  const activeContract = resolveActiveContract(contracts, today)
  const activeInsurance = resolveActiveInsurance(insuranceStatuses, today)
  const weeklySummary = activeContract
    ? summarizeWeeklySchedule(schedules, activeContract.id)
    : { totalMinutes: 0, scheduledDays: 0 }

  return (
    <div className="stack-lg">
      <section className="card" aria-label="활성 사업장 선택">
        <div className="card-row-between">
          <div>
            <span className="card-label">현재 선택된 사업장</span>
            <h2 className="section-title">
              {activeWorkplace ? activeWorkplace.name : '등록된 사업장이 없습니다'}
            </h2>
          </div>

          <div className="inline-actions">
            <label className="sr-only" htmlFor="dashboard-workplace-select">
              사업장 전환
            </label>
            <select
              id="dashboard-workplace-select"
              className="select-input"
              value={activeWorkplace?.id ?? ''}
              onChange={(e) => onSelectWorkplace(e.target.value)}
              disabled={workplaces.length === 0}
            >
              {workplaces.length === 0 ? (
                <option value="">사업장 없음</option>
              ) : (
                workplaces.map((wp) => (
                  <option key={wp.id} value={wp.id}>
                    {wp.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate('workplace')}
            >
              사업장 관리
            </button>
          </div>
        </div>

        {activeWorkplace ? (
          <div className="meta-row">
            <span>규모: {WORKPLACE_SCALE_LABELS[activeWorkplace.scale]}</span>
            <span>정산 시작일: {formatDay(activeWorkplace.settlementStartDay)}</span>
            <span>급여 지급일: {formatDay(activeWorkplace.payDayOfMonth)}</span>
          </div>
        ) : (
          <p className="card-desc">
            먼저 ‘사업장 관리’에서 근무하는 사업장을 등록하면 계약과 근무기록을 분리 관리할 수
            있습니다.
          </p>
        )}
      </section>

      <section className="status-grid" aria-label="핵심 요약">
        <article className="card">
          <span className="card-label">근로계약 및 소정근로</span>
          <span className="card-value">
            {activeContract
              ? `${WAGE_TYPE_LABELS[activeContract.wageType]} ${activeContract.baseAmount.toLocaleString('ko-KR')}원`
              : '미등록'}
          </span>
          <p className="card-desc">
            {activeContract
              ? `주간 소정근로: ${weeklySummary.scheduledDays}일 · ${(weeklySummary.totalMinutes / 60).toFixed(1).replace(/\.0$/, '')}시간`
              : '시급·일급·월급 조건과 주간 소정근로시간을 등록해 주세요.'}
          </p>
          <p className="card-desc">
            {activeInsurance
              ? `국민연금(${INSURANCE_STATE_LABELS[activeInsurance.nationalPension]}), 고용(${INSURANCE_STATE_LABELS[activeInsurance.employmentInsurance]})`
              : '4대보험 가입 상태 미입력'}
          </p>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onNavigate('contract')}
          >
            근로계약·보험 설정
          </button>
        </article>

        <article className="card">
          <span className="card-label">오늘의 출퇴근 상태</span>
          <span className="card-value">주간 근무기록</span>
          <p className="card-desc">
            일요일~토요일의 소정근로와 실제 근무를 등록하고 월간 달력을 확인하세요.
          </p>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onNavigate('worklog')}
          >
            근무기록 등록
          </button>
        </article>

        <article className="card">
          <span className="card-label">저장소 및 연동 상태</span>
          <span className="card-value">
            브라우저 로컬 저장
          </span>
          <span className="pill pill-ok">개인용 · 서버 미연결</span>
          <p className="card-desc">
            사업장·계약·소정근로 데이터는 사업장별로 분리 저장됩니다.
          </p>
        </article>
      </section>

      <section className="card"><h2 className="section-title">예상 급여와 실제 지급액 비교</h2><p className="card-desc">근무를 등록하고 보험 기준액 및 세금을 확인하면 예상 실수령액과 입금액의 차이를 볼 수 있습니다.</p><button type="button" className="btn btn-primary" onClick={()=>onNavigate('payroll')}>급여 검증 열기</button></section>
    </div>
  )
}
