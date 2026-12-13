import type { Workplace, WorkplaceScale } from '../types/domain'

const STORAGE_KEY = 'shiftlog.workplaces.v1'
const ACTIVE_ID_KEY = 'shiftlog.activeWorkplaceId.v1'
const LOCAL_USER_ID = 'local-demo-user'

export interface WorkplaceDraft {
  name: string
  scale: WorkplaceScale
  settlementStartDay: number | null
  payDayOfMonth: number | null
}

const DEFAULT_WORKPLACES: Workplace[] = [
  {
    id: 'wp-cafe-sample',
    userId: LOCAL_USER_ID,
    name: '예시 카페 (시연용 데이터)',
    scale: 'five_or_more',
    settlementStartDay: 1,
    payDayOfMonth: 10,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wp-store-sample',
    userId: LOCAL_USER_ID,
    name: '예시 편의점 야간 (로컬 목 데이터)',
    scale: 'unknown',
    settlementStartDay: 1,
    payDayOfMonth: 15,
    createdAt: '2026-11-05T00:00:00.000Z',
  },
]

export function loadWorkplaces(): Workplace[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_WORKPLACES))
      return DEFAULT_WORKPLACES
    }
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Workplace[]) : DEFAULT_WORKPLACES
  } catch {
    return DEFAULT_WORKPLACES
  }
}

export function saveWorkplaces(workplaces: Workplace[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workplaces))
  } catch {
    // 스토리지 접근이 제한된 환경에서는 메모리 상태로만 동작
  }
}

export function loadActiveWorkplaceId(workplaces: Workplace[]): string | null {
  try {
    const saved = window.localStorage.getItem(ACTIVE_ID_KEY)
    if (saved && workplaces.some((w) => w.id === saved)) {
      return saved
    }
  } catch {
    // 무시
  }
  return workplaces[0]?.id ?? null
}

export function saveActiveWorkplaceId(id: string | null): void {
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_ID_KEY, id)
    } else {
      window.localStorage.removeItem(ACTIVE_ID_KEY)
    }
  } catch {
    // 무시
  }
}

export function createWorkplaceRecord(draft: WorkplaceDraft): Workplace {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `wp-${Date.now()}`

  return {
    id,
    userId: LOCAL_USER_ID,
    name: draft.name.trim(),
    scale: draft.scale,
    settlementStartDay: draft.settlementStartDay,
    payDayOfMonth: draft.payDayOfMonth,
    createdAt: new Date().toISOString(),
  }
}

export const WORKPLACE_SCALE_LABELS: Record<WorkplaceScale, string> = {
  under_5: '5인 미만',
  five_or_more: '5인 이상',
  unknown: '모름 (확인 필요)',
}
