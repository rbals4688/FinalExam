import { useState } from 'react'
import { ContractPage } from './pages/ContractPage'
import { DashboardPage, type NavSectionId } from './pages/DashboardPage'
import { WorkplacePage } from './pages/WorkplacePage'
import {
  buildContractAndSchedules,
  buildSchedulesForContract,
  createInsuranceRecord,
  loadContracts,
  loadInsurances,
  loadSchedules,
  saveContracts,
  saveInsurances,
  saveSchedules,
  type ContractDraft,
  type InsuranceDraft,
} from './services/contractStore'
import {
  createWorkplaceRecord,
  loadActiveWorkplaceId,
  loadWorkplaces,
  saveActiveWorkplaceId,
  saveWorkplaces,
  type WorkplaceDraft,
} from './services/workplaceStore'
import type {
  EmploymentContract,
  InsuranceStatus,
  WorkSchedule,
  Workplace,
} from './types/domain'
import { WorkLogPage } from './pages/WorkLogPage'
import { PayrollPage } from './pages/PayrollPage'
import { loadLogs, loadPaySettings, saveLogs, savePaySettings } from './services/workLogStore'
import type { DayLog, PaySettings } from './domain/workPay'
import './App.css'

interface SectionMeta {
  id: NavSectionId
  label: string
  shortLabel: string
  phase: string
  summary: string
}

const SECTIONS: SectionMeta[] = [
  {
    id: 'dashboard',
    label: '대시보드',
    shortLabel: '홈',
    phase: '1차 구현',
    summary: '선택된 사업장 기준으로 계약·근무 상태와 확인 필요 항목을 요약합니다.',
  },
  {
    id: 'workplace',
    label: '사업장 관리',
    shortLabel: '사업장',
    phase: '1차 구현',
    summary: '복수 사업장을 등록·수정·전환하며 계약과 근무기록을 분리 관리합니다.',
  },
  {
    id: 'contract',
    label: '근로계약·소정근로',
    shortLabel: '계약',
    phase: '2차 구현',
    summary: '시급·일급·월급 유형, 주간 소정근로시간, 계약 버전 및 4대보험 상태를 설정합니다.',
  },
  {
    id: 'worklog',
    label: '근무기록',
    shortLabel: '근무',
    phase: '3차 구현',
    summary: '주간 소정근로 및 실제 출퇴근·휴게시간을 기록하고 월간 달력으로 확인합니다.',
  },
  {
    id: 'payroll',
    label: '급여·지급액 검증',
    shortLabel: '급여',
    phase: '4차 구현',
    summary: '시급제 기본급·수당·공제 추정과 실제 입금액 비교를 제공합니다.',
  },
]

function App() {
  const [logs, setLogs] = useState(loadLogs)
  const [paySettings, setPaySettings] = useState(loadPaySettings)
  const [storageNotice, setStorageNotice] = useState('')
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard')
  const [workplaces, setWorkplaces] = useState<Workplace[]>(() => loadWorkplaces())
  const [activeWorkplaceId, setActiveWorkplaceId] = useState<string | null>(() =>
    loadActiveWorkplaceId(loadWorkplaces()),
  )
  const [contracts, setContracts] = useState<EmploymentContract[]>(() =>
    loadContracts(),
  )
  const [schedules, setSchedules] = useState<WorkSchedule[]>(() => loadSchedules())
  const [insuranceStatuses, setInsuranceStatuses] = useState<InsuranceStatus[]>(
    () => loadInsurances(),
  )

  const current = SECTIONS.find((item) => item.id === activeSection) ?? SECTIONS[0]
  const activeWorkplace =
    workplaces.find((wp) => wp.id === activeWorkplaceId) ?? workplaces[0] ?? null

  const activeWorkplaceContracts = activeWorkplace
    ? contracts.filter((c) => c.workplaceId === activeWorkplace.id)
    : []
  const activeWorkplaceInsurances = activeWorkplace
    ? insuranceStatuses.filter((ins) => ins.workplaceId === activeWorkplace.id)
    : []

  const handleSelectWorkplace = (id: string) => {
    setActiveWorkplaceId(id)
    saveActiveWorkplaceId(id)
  }

  const handleCreateWorkplace = (draft: WorkplaceDraft) => {
    const created = createWorkplaceRecord(draft)
    const next = [...workplaces, created]
    setWorkplaces(next)
    saveWorkplaces(next)
    handleSelectWorkplace(created.id)
  }

  const handleUpdateWorkplace = (id: string, draft: WorkplaceDraft) => {
    const next = workplaces.map((wp) =>
      wp.id === id
        ? {
            ...wp,
            name: draft.name,
            scale: draft.scale,
            settlementStartDay: draft.settlementStartDay,
            payDayOfMonth: draft.payDayOfMonth,
          }
        : wp,
    )
    setWorkplaces(next)
    saveWorkplaces(next)
  }

  const handleDeleteWorkplace = (id: string) => {
    const remainingLogs = {...logs}; delete remainingLogs[id]; setLogs(remainingLogs)
    const remainingSettings = Object.fromEntries(Object.entries(paySettings).filter(([k])=>!k.startsWith(id+':'))); setPaySettings(remainingSettings)
    try { saveLogs(remainingLogs); savePaySettings(remainingSettings) } catch { setStorageNotice('브라우저 저장 실패: 현재 탭에서만 변경되었습니다.') }
    const nextWorkplaces = workplaces.filter((wp) => wp.id !== id)
    setWorkplaces(nextWorkplaces)
    saveWorkplaces(nextWorkplaces)

    const removedContractIds = new Set(
      contracts.filter((c) => c.workplaceId === id).map((c) => c.id),
    )
    const nextContracts = contracts.filter((c) => c.workplaceId !== id)
    setContracts(nextContracts)
    saveContracts(nextContracts)

    const nextSchedules = schedules.filter(
      (s) => !removedContractIds.has(s.contractId),
    )
    setSchedules(nextSchedules)
    saveSchedules(nextSchedules)

    const nextInsurances = insuranceStatuses.filter((i) => i.workplaceId !== id)
    setInsuranceStatuses(nextInsurances)
    saveInsurances(nextInsurances)

    if (activeWorkplaceId === id) {
      handleSelectWorkplace(nextWorkplaces[0]?.id ?? '')
    }
  }

  const handleCreateContract = (draft: ContractDraft) => {
    const { contract, schedules: newSchedules } = buildContractAndSchedules(draft)
    const nextContracts = [contract, ...contracts]
    const nextSchedules = [...schedules, ...newSchedules]
    setContracts(nextContracts)
    setSchedules(nextSchedules)
    saveContracts(nextContracts)
    saveSchedules(nextSchedules)
  }

  const handleUpdateContract = (contractId: string, draft: ContractDraft) => {
    const nextContracts = contracts.map((c) =>
      c.id === contractId
        ? {
            ...c,
            wageType: draft.wageType,
            baseAmount: draft.baseAmount,
            effectiveFrom: draft.effectiveFrom,
            effectiveTo: draft.effectiveTo,
            dailyStandardMinutes: draft.dailyStandardMinutes,
            includedAllowances: draft.includedAllowances,
            includedAllowanceNotes: draft.includedAllowanceNotes,
          }
        : c,
    )
    const replacedSchedules = buildSchedulesForContract(
      contractId,
      draft.weeklyMinutesByDay,
    )
    const nextSchedules = [
      ...schedules.filter((s) => s.contractId !== contractId),
      ...replacedSchedules,
    ]
    setContracts(nextContracts)
    setSchedules(nextSchedules)
    saveContracts(nextContracts)
    saveSchedules(nextSchedules)
  }

  const handleDeleteContract = (contractId: string) => {
    const nextContracts = contracts.filter((c) => c.id !== contractId)
    const nextSchedules = schedules.filter((s) => s.contractId !== contractId)
    setContracts(nextContracts)
    setSchedules(nextSchedules)
    saveContracts(nextContracts)
    saveSchedules(nextSchedules)
  }

  const handleSaveInsurance = (draft: InsuranceDraft) => {
    const existingIndex = insuranceStatuses.findIndex(
      (item) =>
        item.workplaceId === draft.workplaceId &&
        item.effectiveFrom === draft.effectiveFrom,
    )
    let nextInsurances: InsuranceStatus[]
    if (existingIndex >= 0) {
      nextInsurances = insuranceStatuses.map((item, idx) =>
        idx === existingIndex
          ? {
              ...item,
              nationalPension: draft.nationalPension,
              healthInsurance: draft.healthInsurance,
              employmentInsurance: draft.employmentInsurance,
            }
          : item,
      )
    } else {
      nextInsurances = [createInsuranceRecord(draft), ...insuranceStatuses]
    }
    setInsuranceStatuses(nextInsurances)
    saveInsurances(nextInsurances)
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="주 메뉴">
        <div className="brand">
          <span className="brand-title">ShiftLog</span>
          <span className="brand-sub">근무시간 기록 및 급여 검증</span>
        </div>

        <div className="sidebar-active-box">
          <span className="card-label">활성 사업장</span>
          <span className="sidebar-active-name">
            {activeWorkplace ? activeWorkplace.name : '미선택'}
          </span>
        </div>

        <nav className="nav-list">
          {SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              className="nav-item"
              aria-current={activeSection === section.id ? 'page' : undefined}
              onClick={() => setActiveSection(section.id)}
            >
              <span>{section.label}</span>
              <span className="nav-badge">{section.phase}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="main-area">
        <header className="mobile-header">
          <span className="brand-title">ShiftLog</span>
          <span className="pill pill-ok">
            {activeWorkplace ? activeWorkplace.name : '사업장 미선택'}
          </span>
        </header>

        <main className="content-container">
          <div className="page-header">
            <h1>{current.label}</h1>
            <p>{current.summary}</p>
          </div>

          {activeSection === 'dashboard' && (
            <DashboardPage
              workplaces={workplaces}
              activeWorkplace={activeWorkplace}
              contracts={activeWorkplaceContracts}
              schedules={schedules}
              insuranceStatuses={activeWorkplaceInsurances}
              onSelectWorkplace={handleSelectWorkplace}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'workplace' && (
            <WorkplacePage
              workplaces={workplaces}
              activeWorkplaceId={activeWorkplace?.id ?? null}
              onSelectWorkplace={handleSelectWorkplace}
              onCreateWorkplace={handleCreateWorkplace}
              onUpdateWorkplace={handleUpdateWorkplace}
              onDeleteWorkplace={handleDeleteWorkplace}
            />
          )}

          {activeSection === 'contract' && (
            <ContractPage
              key={activeWorkplace?.id ?? 'none'}
              workplace={activeWorkplace}
              contracts={activeWorkplaceContracts}
              schedules={schedules}
              insuranceStatuses={activeWorkplaceInsurances}
              onCreateContract={handleCreateContract}
              onUpdateContract={handleUpdateContract}
              onDeleteContract={handleDeleteContract}
              onSaveInsurance={handleSaveInsurance}
            />
          )}

          {activeSection === 'worklog' && <WorkLogPage key={activeWorkplace?.id??'none'} workplace={activeWorkplace} contracts={activeWorkplaceContracts} schedules={schedules} days={activeWorkplace?logs[activeWorkplace.id]??{}:{}} onChange={(days:Record<string,DayLog>)=>{if(!activeWorkplace)return;const next={...logs,[activeWorkplace.id]:days};setLogs(next);try{saveLogs(next);setStorageNotice('')}catch{setStorageNotice('브라우저 저장 실패: 현재 탭에서만 기록이 유지됩니다.')}}} onPayroll={()=>setActiveSection('payroll')}/>}
          {activeSection === 'payroll' && <PayrollPage key={activeWorkplace?.id??'none'} workplace={activeWorkplace} contracts={activeWorkplaceContracts} insurance={activeWorkplaceInsurances} days={activeWorkplace?logs[activeWorkplace.id]??{}:{}} settings={paySettings} onSettings={(key:string,value:PaySettings)=>{const next={...paySettings,[key]:value};setPaySettings(next);try{savePaySettings(next);setStorageNotice('')}catch{setStorageNotice('브라우저 저장 실패: 현재 탭에서만 기록이 유지됩니다.')}}} onWorklog={()=>setActiveSection('worklog')}/>}
          {storageNotice&&<p role="alert" className="form-error">{storageNotice}</p>}

          <section className="notice-box" aria-label="안내">
            <strong>계산 및 검증 원칙 안내 (PRD 부록 A-4)</strong>
            ShiftLog의 결과는 사용자가 급여 내역을 확인하도록 돕는 예상치이며, 지급액 차이가
            곧바로 임금체불 확정액을 의미하지 않습니다. 정보가 부족한 항목은 임의로 0원 처리하지
            않고 ‘확인 필요’ 또는 ‘미확정’ 상태로 구분해 표시합니다.
          </section>
        </main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="모바일 하단 메뉴">
        {SECTIONS.map((section) => (
          <button
            key={section.id}
            type="button"
            className="mobile-nav-btn"
            aria-current={activeSection === section.id ? 'page' : undefined}
            onClick={() => setActiveSection(section.id)}
          >
            <span>{section.shortLabel}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

export default App
