import { useState, type FormEvent } from 'react'
import {
  WORKPLACE_SCALE_LABELS,
  type WorkplaceDraft,
} from '../services/workplaceStore'
import type { Workplace, WorkplaceScale } from '../types/domain'

interface WorkplacePageProps {
  workplaces: Workplace[]
  activeWorkplaceId: string | null
  onSelectWorkplace: (id: string) => void
  onCreateWorkplace: (draft: WorkplaceDraft) => void
  onUpdateWorkplace: (id: string, draft: WorkplaceDraft) => void
  onDeleteWorkplace: (id: string) => void
}

function parseOptionalDay(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  if (!Number.isInteger(num) || num < 1 || num > 31) return null
  return num
}

export function WorkplacePage({
  workplaces,
  activeWorkplaceId,
  onSelectWorkplace,
  onCreateWorkplace,
  onUpdateWorkplace,
  onDeleteWorkplace,
}: WorkplacePageProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [scale, setScale] = useState<WorkplaceScale>('unknown')
  const [settlementStartDay, setSettlementStartDay] = useState('1')
  const [payDayOfMonth, setPayDayOfMonth] = useState('10')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setScale('unknown')
    setSettlementStartDay('1')
    setPayDayOfMonth('10')
    setErrorMsg(null)
  }

  const startEdit = (wp: Workplace) => {
    setEditingId(wp.id)
    setName(wp.name)
    setScale(wp.scale)
    setSettlementStartDay(wp.settlementStartDay ? String(wp.settlementStartDay) : '')
    setPayDayOfMonth(wp.payDayOfMonth ? String(wp.payDayOfMonth) : '')
    setErrorMsg(null)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()

    const trimmedName = name.trim()
    if (!trimmedName) {
      setErrorMsg('사업장명을 입력해 주세요.')
      return
    }

    if (settlementStartDay.trim() && parseOptionalDay(settlementStartDay) === null) {
      setErrorMsg('정산 시작일은 1~31 사이의 정수로 입력해 주세요.')
      return
    }

    if (payDayOfMonth.trim() && parseOptionalDay(payDayOfMonth) === null) {
      setErrorMsg('급여 지급일은 1~31 사이의 정수로 입력해 주세요.')
      return
    }

    const draft: WorkplaceDraft = {
      name: trimmedName,
      scale,
      settlementStartDay: parseOptionalDay(settlementStartDay),
      payDayOfMonth: parseOptionalDay(payDayOfMonth),
    }

    if (editingId) {
      onUpdateWorkplace(editingId, draft)
    } else {
      onCreateWorkplace(draft)
    }
    resetForm()
  }

  return (
    <div className="two-col-layout">
      <section className="card" aria-label="사업장 등록 및 수정">
        <div className="card-row-between">
          <h2 className="section-title">
            {editingId ? '사업장 정보 수정' : '새 사업장 등록'}
          </h2>
          {editingId && (
            <button type="button" className="btn btn-ghost" onClick={resetForm}>
              새로 등록으로 전환
            </button>
          )}
        </div>

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="wp-name">사업장명 *</label>
            <input
              id="wp-name"
              type="text"
              className="text-input"
              placeholder="예: OO카페 강남점"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="wp-scale">상시근로자 규모 (F-02)</label>
            <select
              id="wp-scale"
              className="select-input"
              value={scale}
              onChange={(e) => setScale(e.target.value as WorkplaceScale)}
            >
              <option value="under_5">5인 미만</option>
              <option value="five_or_more">5인 이상</option>
              <option value="unknown">모름 (추후 확인 필요)</option>
            </select>
            <span className="field-hint">
              규모가 확인되지 않은 경우 ‘모름’으로 두고 법정 가산수당을 임의 적용하지 않습니다.
            </span>
          </div>

          <div className="field-grid-2">
            <div className="field">
              <label htmlFor="wp-settlement-day">급여 정산 시작일 (1~31)</label>
              <input
                id="wp-settlement-day"
                type="number"
                min={1}
                max={31}
                className="text-input"
                placeholder="예: 1"
                value={settlementStartDay}
                onChange={(e) => setSettlementStartDay(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="wp-pay-day">급여 지급일 (1~31)</label>
              <input
                id="wp-pay-day"
                type="number"
                min={1}
                max={31}
                className="text-input"
                placeholder="예: 10"
                value={payDayOfMonth}
                onChange={(e) => setPayDayOfMonth(e.target.value)}
              />
            </div>
          </div>

          {errorMsg && (
            <p className="error-text" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="inline-actions">
            <button type="submit" className="btn btn-primary">
              {editingId ? '수정 저장' : '사업장 등록'}
            </button>
            {editingId && (
              <button type="button" className="btn btn-secondary" onClick={resetForm}>
                취소
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="card" aria-label="등록된 사업장 목록">
        <div className="card-row-between">
          <h2 className="section-title">등록된 사업장 ({workplaces.length})</h2>
          <span className="card-label">사업장별 계약·기록 분리</span>
        </div>

        {workplaces.length === 0 ? (
          <p className="card-desc">등록된 사업장이 없습니다. 왼쪽 폼에서 사업장을 추가하세요.</p>
        ) : (
          <ul className="workplace-list">
            {workplaces.map((wp) => {
              const isActive = wp.id === activeWorkplaceId
              return (
                <li
                  key={wp.id}
                  className={isActive ? 'workplace-item active' : 'workplace-item'}
                >
                  <div className="workplace-info">
                    <div className="workplace-title-row">
                      <strong>{wp.name}</strong>
                      {isActive && <span className="pill pill-ok">선택됨</span>}
                    </div>
                    <div className="meta-row">
                      <span>규모: {WORKPLACE_SCALE_LABELS[wp.scale]}</span>
                      <span>
                        정산: {wp.settlementStartDay ? `매월 ${wp.settlementStartDay}일` : '미설정'}
                      </span>
                      <span>
                        지급: {wp.payDayOfMonth ? `매월 ${wp.payDayOfMonth}일` : '미설정'}
                      </span>
                    </div>
                  </div>

                  <div className="inline-actions">
                    {!isActive && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onSelectWorkplace(wp.id)}
                      >
                        선택
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => startEdit(wp)}
                    >
                      수정
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost"
                      onClick={() => {
                        if (!window.confirm('사업장과 연결된 계약·근무·급여 기록을 삭제할까요?')) return
                        if (editingId === wp.id) resetForm()
                        onDeleteWorkplace(wp.id)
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
    </div>
  )
}
