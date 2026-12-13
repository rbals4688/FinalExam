import { useState, type FormEvent } from 'react'
import {
  collectContractAndInsuranceGaps,
  resolveActiveContract,
  resolveActiveInsurance,
  summarizeWeeklySchedule,
} from '../domain/contractResolver'
import {
  INSURANCE_STATE_LABELS,
  WAGE_TYPE_LABELS,
  WEEKDAYS_MON_FIRST,
  type ContractDraft,
  type InsuranceDraft,
} from '../services/contractStore'
import type {
  EmploymentContract,
  IncludedAllowanceFlags,
  InsuranceEnrollmentState,
  InsuranceStatus,
  WageType,
  WorkSchedule,
  Workplace,
} from '../types/domain'

interface ContractPageProps {
  workplace: Workplace | null
  contracts: EmploymentContract[]
  schedules: WorkSchedule[]
  insuranceStatuses: InsuranceStatus[]
  onCreateContract: (draft: ContractDraft) => void
  onUpdateContract: (contractId: string, draft: ContractDraft) => void
  onDeleteContract: (contractId: string) => void
  onSaveInsurance: (draft: InsuranceDraft) => void
}

const EMPTY_ALLOWANCES: IncludedAllowanceFlags = {
  weeklyHoliday: false,
  overtime: false,
  night: false,
  holiday: false,
}

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function emptyWeeklyHours(): Record<number, string> {
  return { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 0: '' }
}

function formatHoursFromMinutes(minutes: number): string {
  const hours = minutes / 60
  return Number.isInteger(hours) ? `${hours}시간` : `${hours.toFixed(1)}시간`
}

export function ContractPage({
  workplace,
  contracts,
  schedules,
  insuranceStatuses,
  onCreateContract,
  onUpdateContract,
  onDeleteContract,
  onSaveInsurance,
}: ContractPageProps) {
  const today = todayIso()
  const activeContract = resolveActiveContract(contracts, today)
  const activeInsurance = resolveActiveInsurance(insuranceStatuses, today)

  // 근로계약 폼 상태
  const [editingContractId, setEditingContractId] = useState<string | null>(null)
  const [wageType, setWageType] = useState<WageType>('hourly')
  const [baseAmount, setBaseAmount] = useState('')
  const [effectiveFrom, setEffectiveFrom] = useState(today)
  const [effectiveTo, setEffectiveTo] = useState('')
  const [dailyStandardHours, setDailyStandardHours] = useState('8')
  const [includedAllowances, setIncludedAllowances] =
    useState<IncludedAllowanceFlags>(EMPTY_ALLOWANCES)
  const [includedNotes, setIncludedNotes] = useState('')
  const [weeklyHours, setWeeklyHours] = useState<Record<number, string>>(
    emptyWeeklyHours,
  )
  const [contractError, setContractError] = useState<string | null>(null)

  // 4대보험 폼 상태
  const [insEffectiveFrom, setInsEffectiveFrom] = useState(
    activeInsurance?.effectiveFrom ?? today,
  )
  const [nationalPension, setNationalPension] =
    useState<InsuranceEnrollmentState>(
      activeInsurance?.nationalPension ?? 'unknown',
    )
  const [healthInsurance, setHealthInsurance] =
    useState<InsuranceEnrollmentState>(
      activeInsurance?.healthInsurance ?? 'unknown',
    )
  const [employmentInsurance, setEmploymentInsurance] =
    useState<InsuranceEnrollmentState>(
      activeInsurance?.employmentInsurance ?? 'unknown',
    )
  const [insSavedMessage, setInsSavedMessage] = useState<string | null>(null)

  if (!workplace) {
    return (
      <section className="card">
        <h2 className="section-title">선택된 사업장이 없습니다</h2>
        <p className="card-desc">
          먼저 ‘사업장 관리’에서 사업장을 등록하거나 선택해 주세요. 근로계약과 4대보험 상태는
          사업장별로 독립 저장됩니다.
        </p>
      </section>
    )
  }

  const resetContractForm = () => {
    setEditingContractId(null)
    setWageType('hourly')
    setBaseAmount('')
    setEffectiveFrom(today)
    setEffectiveTo('')
    setDailyStandardHours('8')
    setIncludedAllowances(EMPTY_ALLOWANCES)
    setIncludedNotes('')
    setWeeklyHours(emptyWeeklyHours())
    setContractError(null)
  }

  const loadContractForEdit = (ctr: EmploymentContract) => {
    setEditingContractId(ctr.id)
    setWageType(ctr.wageType)
    setBaseAmount(String(ctr.baseAmount))
    setEffectiveFrom(ctr.effectiveFrom)
    setEffectiveTo(ctr.effectiveTo ?? '')
    setDailyStandardHours(
      ctr.dailyStandardMinutes ? String(ctr.dailyStandardMinutes / 60) : '8',
    )
    setIncludedAllowances(ctr.includedAllowances ?? EMPTY_ALLOWANCES)
    setIncludedNotes(ctr.includedAllowanceNotes ?? '')

    const nextWeekly = emptyWeeklyHours()
    for (const sch of schedules.filter((s) => s.contractId === ctr.id)) {
      nextWeekly[sch.weekday] = String(sch.scheduledMinutes / 60)
    }
    setWeeklyHours(nextWeekly)
    setContractError(null)
  }

  const totalWeeklyMinutes = Object.values(weeklyHours).reduce((sum, raw) => {
    const num = Number(raw)
    if (!Number.isFinite(num) || num <= 0) return sum
    return sum + Math.round(num * 60)
  }, 0)

  const scheduledDayCount = Object.values(weeklyHours).filter((raw) => {
    const num = Number(raw)
    return Number.isFinite(num) && num > 0
  }).length

  const handleContractSubmit = (e: FormEvent) => {
    e.preventDefault()

    const parsedAmount = Number(baseAmount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setContractError('급여 금액은 0보다 큰 숫자로 입력해 주세요.')
      return
    }

    if (!effectiveFrom) {
      setContractError('계약 적용 시작일을 선택해 주세요.')
      return
    }

    if (effectiveTo && effectiveTo < effectiveFrom) {
      setContractError('계약 적용 종료일은 시작일보다 빠를 수 없습니다.')
      return
    }

    let parsedDailyMinutes: number | null = null
    if (wageType === 'daily') {
      const hours = Number(dailyStandardHours)
      if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
        setContractError('일급제의 1일 기준 근로시간은 0 초과 24 이하로 입력해 주세요.')
        return
      }
      parsedDailyMinutes = Math.round(hours * 60)
    }

    const weeklyMinutesByDay: Record<number, number> = {}
    for (const { weekday } of WEEKDAYS_MON_FIRST) {
      const raw = weeklyHours[weekday]?.trim() ?? ''
      if (!raw) {
        weeklyMinutesByDay[weekday] = 0
        continue
      }
      const hours = Number(raw)
      if (!Number.isFinite(hours) || hours < 0 || hours > 24) {
        setContractError('요일별 소정근로시간은 0~24시간 범위로 입력해 주세요.')
        return
      }
      weeklyMinutesByDay[weekday] = Math.round(hours * 60)
    }

    const draft: ContractDraft = {
      workplaceId: workplace.id,
      wageType,
      baseAmount: Math.round(parsedAmount),
      effectiveFrom,
      effectiveTo: effectiveTo.trim() ? effectiveTo.trim() : null,
      dailyStandardMinutes: parsedDailyMinutes,
      includedAllowances:
        wageType === 'monthly' ? includedAllowances : EMPTY_ALLOWANCES,
      includedAllowanceNotes: includedNotes.trim() || null,
      weeklyMinutesByDay,
    }

    if (editingContractId) {
      onUpdateContract(editingContractId, draft)
    } else {
      onCreateContract(draft)
    }
    resetContractForm()
  }

  const handleInsuranceSubmit = (e: FormEvent) => {
    e.preventDefault()
    onSaveInsurance({
      workplaceId: workplace.id,
      effectiveFrom: insEffectiveFrom || today,
      nationalPension,
      healthInsurance,
      employmentInsurance,
    })
    setInsSavedMessage('4대보험 가입 상태가 저장되었습니다.')
  }

  const currentGaps = collectContractAndInsuranceGaps({
    contract: activeContract,
    schedules,
    insuranceStatus: activeInsurance,
  })

  return (
    <div className="stack-lg">
      <section className="card" aria-label="계약 및 보험 설정 요약">
        <div className="card-row-between">
          <div>
            <span className="card-label">대상 사업장</span>
            <h2 className="section-title">{workplace.name}</h2>
          </div>
          <span className={currentGaps.length === 0 ? 'pill pill-ok' : 'pill pill-warn'}>
            {currentGaps.length === 0
              ? '필수 입력 조건 충족'
              : `확인 필요 ${currentGaps.length}건`}
          </span>
        </div>
        {currentGaps.length > 0 && (
          <ul className="reason-list">
            {currentGaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="two-col-layout">
        <section className="card" aria-label="근로계약 및 주간 소정근로 입력">
          <div className="card-row-between">
            <h2 className="section-title">
              {editingContractId ? '근로계약 버전 수정' : '새 근로계약 버전 추가'}
            </h2>
            {editingContractId && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={resetContractForm}
              >
                새 버전 등록으로 전환
              </button>
            )}
          </div>

          <form className="form-stack" onSubmit={handleContractSubmit} noValidate>
            <div className="field">
              <label htmlFor="ctr-wage-type">급여 유형 (F-03) *</label>
              <select
                id="ctr-wage-type"
                className="select-input"
                value={wageType}
                onChange={(e) => setWageType(e.target.value as WageType)}
              >
                <option value="hourly">시급제</option>
                <option value="daily">일급제</option>
                <option value="monthly">월급제</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="ctr-base-amount">
                {wageType === 'hourly'
                  ? '계약 시급 (원) *'
                  : wageType === 'daily'
                    ? '계약 일급 (원) *'
                    : '계약 월급 (원) *'}
              </label>
              <input
                id="ctr-base-amount"
                type="number"
                min={1}
                className="text-input"
                placeholder={
                  wageType === 'hourly'
                    ? '예: 10030'
                    : wageType === 'daily'
                      ? '예: 90000'
                      : '예: 2100000'
                }
                value={baseAmount}
                onChange={(e) => setBaseAmount(e.target.value)}
              />
            </div>

            {wageType === 'daily' && (
              <div className="field">
                <label htmlFor="ctr-daily-hours">1일 소정 기준시간 (시간) *</label>
                <input
                  id="ctr-daily-hours"
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={24}
                  className="text-input"
                  value={dailyStandardHours}
                  onChange={(e) => setDailyStandardHours(e.target.value)}
                />
                <span className="field-hint">
                  일급제 계산 시 기본급 기준 시간을 구분하기 위해 필요합니다.
                </span>
              </div>
            )}

            {wageType === 'monthly' && (
              <div className="field">
                <span className="field-label-text">월급에 이미 포함된 수당 항목 (T-10)</span>
                <div className="checkbox-grid">
                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={includedAllowances.weeklyHoliday}
                      onChange={(e) =>
                        setIncludedAllowances((prev) => ({
                          ...prev,
                          weeklyHoliday: e.target.checked,
                        }))
                      }
                    />
                    <span>주휴수당 포함</span>
                  </label>
                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={includedAllowances.overtime}
                      onChange={(e) =>
                        setIncludedAllowances((prev) => ({
                          ...prev,
                          overtime: e.target.checked,
                        }))
                      }
                    />
                    <span>고정 연장수당 포함</span>
                  </label>
                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={includedAllowances.night}
                      onChange={(e) =>
                        setIncludedAllowances((prev) => ({
                          ...prev,
                          night: e.target.checked,
                        }))
                      }
                    />
                    <span>야간수당 포함</span>
                  </label>
                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={includedAllowances.holiday}
                      onChange={(e) =>
                        setIncludedAllowances((prev) => ({
                          ...prev,
                          holiday: e.target.checked,
                        }))
                      }
                    />
                    <span>유급휴일·휴일수당 포함</span>
                  </label>
                </div>
                <span className="field-hint">
                  월급에 이미 포함된 수당은 후속 급여 계산 시 중복 합산하지 않습니다.
                </span>
              </div>
            )}

            <div className="field-grid-2">
              <div className="field">
                <label htmlFor="ctr-from">적용 시작일 *</label>
                <input
                  id="ctr-from"
                  type="date"
                  className="text-input"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="ctr-to">적용 종료일 (선택)</label>
                <input
                  id="ctr-to"
                  type="date"
                  className="text-input"
                  value={effectiveTo}
                  onChange={(e) => setEffectiveTo(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <div className="card-row-between">
                <span className="field-label-text">주간 소정근로일 및 시간 (시간)</span>
                <span className="card-label">
                  합계: {scheduledDayCount}일 · {formatHoursFromMinutes(totalWeeklyMinutes)}
                </span>
              </div>
              <div className="weekday-grid">
                {WEEKDAYS_MON_FIRST.map(({ weekday, label }) => (
                  <div key={weekday} className="weekday-cell">
                    <label htmlFor={`sch-day-${weekday}`}>{label}</label>
                    <input
                      id={`sch-day-${weekday}`}
                      type="number"
                      step="0.5"
                      min={0}
                      max={24}
                      placeholder="0"
                      className="text-input weekday-input"
                      value={weeklyHours[weekday] ?? ''}
                      onChange={(e) =>
                        setWeeklyHours((prev) => ({
                          ...prev,
                          [weekday]: e.target.value,
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
              <span className="field-hint">
                주휴수당 및 결근 여부 판단을 위해 계약상 정해진 요일별 근로시간을 입력합니다.
              </span>
            </div>

            <div className="field">
              <label htmlFor="ctr-notes">수당·유급휴일 특약 메모 (선택)</label>
              <input
                id="ctr-notes"
                type="text"
                className="text-input"
                placeholder="예: 식대 비과세 별도, 수습기간 조건 등"
                value={includedNotes}
                onChange={(e) => setIncludedNotes(e.target.value)}
              />
            </div>

            {contractError && (
              <p className="error-text" role="alert">
                {contractError}
              </p>
            )}

            <div className="inline-actions">
              <button type="submit" className="btn btn-primary">
                {editingContractId ? '계약 버전 수정 저장' : '계약 버전 등록'}
              </button>
              {editingContractId && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={resetContractForm}
                >
                  취소
                </button>
              )}
            </div>
          </form>
        </section>

        <div className="stack-lg">
          <section className="card" aria-label="저장된 근로계약 버전 목록">
            <div className="card-row-between">
              <h2 className="section-title">계약 버전 목록 ({contracts.length})</h2>
              <span className="card-label">과거 기간 재계산 보존</span>
            </div>

            {contracts.length === 0 ? (
              <p className="card-desc">
                이 사업장에 등록된 근로계약이 없습니다. 왼쪽 폼에서 계약 조건을 추가해 주세요.
              </p>
            ) : (
              <ul className="workplace-list">
                {contracts.map((ctr) => {
                  const isCurrent = activeContract?.id === ctr.id
                  const weeklySummary = summarizeWeeklySchedule(schedules, ctr.id)
                  const dayDetails = WEEKDAYS_MON_FIRST.map(({ weekday, label }) => {
                    const found = schedules.find(
                      (s) => s.contractId === ctr.id && s.weekday === weekday,
                    )
                    return found && found.scheduledMinutes > 0
                      ? `${label}(${formatHoursFromMinutes(found.scheduledMinutes)})`
                      : null
                  }).filter(Boolean)

                  return (
                    <li
                      key={ctr.id}
                      className={isCurrent ? 'workplace-item active' : 'workplace-item'}
                    >
                      <div className="workplace-info">
                        <div className="workplace-title-row">
                          <strong>
                            {WAGE_TYPE_LABELS[ctr.wageType]}{' '}
                            {ctr.baseAmount.toLocaleString('ko-KR')}원
                          </strong>
                          {isCurrent && <span className="pill pill-ok">현재 적용</span>}
                          {weeklySummary.totalMinutes === 0 && (
                            <span className="pill pill-warn">소정근로 미입력</span>
                          )}
                        </div>
                        <div className="meta-row">
                          <span>
                            기간: {ctr.effectiveFrom} ~ {ctr.effectiveTo ?? '현재'}
                          </span>
                          <span>
                            주간 소정:{' '}
                            {weeklySummary.totalMinutes > 0
                              ? `${weeklySummary.scheduledDays}일 / ${formatHoursFromMinutes(weeklySummary.totalMinutes)}`
                              : '미설정'}
                          </span>
                        </div>
                        {dayDetails.length > 0 && (
                          <div className="meta-row">
                            <span>요일별: {dayDetails.join(', ')}</span>
                          </div>
                        )}
                        {ctr.wageType === 'monthly' && (
                          <div className="meta-row">
                            <span>
                              포함 수당:{' '}
                              {[
                                ctr.includedAllowances.weeklyHoliday && '주휴',
                                ctr.includedAllowances.overtime && '연장',
                                ctr.includedAllowances.night && '야간',
                                ctr.includedAllowances.holiday && '휴일',
                              ]
                                .filter(Boolean)
                                .join(', ') || '없음/미체크'}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="inline-actions">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => loadContractForEdit(ctr)}
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost"
                          onClick={() => {
                            if (editingContractId === ctr.id) resetContractForm()
                            onDeleteContract(ctr.id)
                          }}
                        >
                          삭제
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="card" aria-label="4대보험 가입 상태 설정">
            <div className="card-row-between">
              <h2 className="section-title">4대보험 가입 상태 (F-08)</h2>
              <span className="card-label">
                {activeInsurance
                  ? `적용일 ${activeInsurance.effectiveFrom}`
                  : '미설정'}
              </span>
            </div>

            <form className="form-stack" onSubmit={handleInsuranceSubmit}>
              <div className="field">
                <label htmlFor="ins-from">적용 시작일</label>
                <input
                  id="ins-from"
                  type="date"
                  className="text-input"
                  value={insEffectiveFrom}
                  onChange={(e) => {
                    setInsEffectiveFrom(e.target.value)
                    setInsSavedMessage(null)
                  }}
                />
              </div>

              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="ins-pension">국민연금</label>
                  <select
                    id="ins-pension"
                    className="select-input"
                    value={nationalPension}
                    onChange={(e) => {
                      setNationalPension(e.target.value as InsuranceEnrollmentState)
                      setInsSavedMessage(null)
                    }}
                  >
                    <option value="enrolled">{INSURANCE_STATE_LABELS.enrolled}</option>
                    <option value="not_enrolled">
                      {INSURANCE_STATE_LABELS.not_enrolled}
                    </option>
                    <option value="unknown">{INSURANCE_STATE_LABELS.unknown}</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="ins-health">건강보험</label>
                  <select
                    id="ins-health"
                    className="select-input"
                    value={healthInsurance}
                    onChange={(e) => {
                      setHealthInsurance(e.target.value as InsuranceEnrollmentState)
                      setInsSavedMessage(null)
                    }}
                  >
                    <option value="enrolled">{INSURANCE_STATE_LABELS.enrolled}</option>
                    <option value="not_enrolled">
                      {INSURANCE_STATE_LABELS.not_enrolled}
                    </option>
                    <option value="unknown">{INSURANCE_STATE_LABELS.unknown}</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="ins-emp">고용보험</label>
                <select
                  id="ins-emp"
                  className="select-input"
                  value={employmentInsurance}
                  onChange={(e) => {
                    setEmploymentInsurance(
                      e.target.value as InsuranceEnrollmentState,
                    )
                    setInsSavedMessage(null)
                  }}
                >
                  <option value="enrolled">{INSURANCE_STATE_LABELS.enrolled}</option>
                  <option value="not_enrolled">
                    {INSURANCE_STATE_LABELS.not_enrolled}
                  </option>
                  <option value="unknown">{INSURANCE_STATE_LABELS.unknown}</option>
                </select>
              </div>

              <span className="field-hint">
                산재보험은 근로자 급여 공제 항목으로 계산하지 않습니다. ‘모름’으로 설정한 보험은
                0원 공제로 처리하지 않고 급여 계산 시 ‘미확정’으로 표시합니다.
              </span>

              {insSavedMessage && (
                <p className="ok-text" role="status">
                  {insSavedMessage}
                </p>
              )}

              <div className="inline-actions">
                <button type="submit" className="btn btn-primary">
                  4대보험 상태 저장
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}
