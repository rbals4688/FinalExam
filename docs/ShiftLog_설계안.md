# ShiftLog 설계안: 요구사항 대응표 · 화면구조 · 데이터 모델 · 계산 엔진 경계

> 기준 문서: [ShiftLog_PRD_전체요구사항.md](./ShiftLog_PRD_전체요구사항.md) · [AGENTS.md](../AGENTS.md)  
> 주의: 본 문서는 PRD의 `[확정]`·`[제안]`·`[가정]`·`[미정]` 상태를 변경하지 않으며, 구현 순서와 모듈 경계를 정리한 기술 설계 초안입니다.

---

## 1. 요구사항 대응표 (F-01 ~ F-14)

| ID | 기능명 | 우선순위 | 담당 화면 | 주요 데이터 엔터티 | 담당 모듈 / 경계 |
| --- | --- | --- | --- | --- | --- |
| F-01 | 회원가입·로그인 | P0 | 로그인/회원가입 모달·페이지 | `User` (`auth.users`) | `authService` + Supabase Auth |
| F-02 | 사업장 등록·관리 | P0 | 사업장 관리 (`WorkplacePage`) | `Workplace` | `workplaceService` |
| F-03 | 급여·근로계약 조건 설정 | P0 | 근로계약 (`ContractPage`) | `EmploymentContract`, `WorkSchedule` | `contractService`, `contractResolver` |
| F-04 | 출퇴근·휴게 타이머 | P0 | 대시보드 / 근무기록 (`WorklogPage`) | `WorkRecord`, `BreakRecord` | `workRecordService`, `timeValidation` |
| F-05 | 근무기록 직접 입력·수정 | P0 | 근무기록 (`WorklogPage`) | `WorkRecord`, `BreakRecord` | `workRecordService`, `timeValidation` |
| F-06 | 월별 근무내역 조회 | P0 | 근무기록 (`WorklogPage`) | `WorkRecord`, `BreakRecord` | `workRecordService`, `timeValidation` |
| F-07 | 기본급 및 수당 계산 | P0 | 급여 검증 (`PayrollPage`) | `PayrollCalculation`, `CalculationRule` | `payrollEngine` (공식 검증 후 구현) |
| F-08 | 4대보험·세금 예상 | P0 | 근로계약 / 급여 검증 | `InsuranceStatus`, `PayrollCalculation` | `deductionEngine` (공식 검증 후 구현) |
| F-09 | 실제 입금액 비교 | P0 | 급여 검증 (`PayrollPage`) | `PayPeriod`, `ActualPayment` | `payrollReconciler` |
| F-10 | 계산 상세 설명·상태 표시 | P0 | 대시보드 / 급여 검증 | `PayrollCalculation`, `CalculationRule` | `payrollEngine` (`CalculationStatus`) |
| F-11 | 근로계약서·증빙 보관 | P1 | 근로계약 / 증빙 | Supabase Storage + 메타 테이블 | 후속 P1 |
| F-12 | 급여명세서 항목별 대조 | P1 | 급여 검증 상세 | 명세서 항목 모델 | 후속 P1 |
| F-13 | 수정 이력 상세 조회 | P1 | 근무기록/계약 이력 | 감사 로그 테이블 | 후속 P1 |
| F-14 | 금융계좌 자동 연동 | P2 | 실제 입금액 연동 | 외부 연동 어댑터 | 장기 검토 P2 |

---

## 2. 화면 구조 및 구현 순서 (`FIRST_PROMPT.md` 5번 기준)

모바일(`768px` 미만: 상단 헤더 + 하단 5탭)과 PC(`768px` 이상: 좌측 사이드바 + 본문)에서 동일한 정보 구조를 유지합니다.

1. **대시보드 (1차 구현)**
   - 활성 사업장 선택기(복수 사업장 전환 시 전체 데이터 격리)
   - 오늘의 근무 상태 요약 카드(타이머 연동 예정)
   - 이번 정산기간 요약(기록 건수·확인 필요 항목 수)
   - 빠른 이동(사업장 등록, 계약 설정, 근무기록 입력)
2. **사업장 등록·관리 (1차 구현 — F-02)**
   - 사업장 추가/수정/전환
   - 입력 항목: 사업장명, 상시근로자 규모 구분(`5인 미만` / `5인 이상` / `모름`), 급여 정산 시작일(매월 N일 또는 말일 기준), 급여 지급일, 계약 시작 참고일
3. **근로계약 & 주간 소정근로 (2차 구현 — F-03, F-08)**
   - 급여 유형(`시급` / `일급` / `월급`) 전환에 따른 동적 입력 필드
   - 계약 적용기간(`effective_from` ~ `effective_to`) 기반 버전 관리
   - 요일별 주간 소정근로일 및 소정근로시간(`WorkSchedule`)
   - 4대보험 가입상태(`가입` / `미가입` / `모름` — ‘모름’을 0원 처리하지 않음)
4. **실제 근무기록 입력·조회 (3차 구현 — F-04, F-05, F-06)**
   - 출근 → 휴게 시작 → 휴게 종료 → 퇴근 상태 전이 타이머(서버/저장소 영속화)
   - 수동 입력/수정 폼(자정 경계 `22:00~익일 02:00`, 휴게 범위 검증, 동일 사업장 시간 겹침 차단)
   - 월별 달력형 + 목록형 전환 조회 및 월 합계 표시
5. **급여 검증 & 실제 입금액 비교 (4차 구현 — F-07 ~ F-10)**
   - 공식 기준·테스트 케이스(`T-01`~`T-16`) 확정 후 기본급·수당·공제 산출
   - 계산 상태 4분류 배지(`계산 완료`, `일부 추정`, `정보 부족으로 미완료`, `해당 수당 0원`)
   - 실제 입금액 입력 및 차이 분석(`실제 입금액 - 예상 실수령액`) + 법적 안내 문구

---

## 3. 데이터 모델 및 PostgreSQL ERD

모든 사업장 하위 엔터티는 `user_id` 및 `workplace_id`로 격리하며, Supabase Row Level Security(RLS)로 `auth.uid() = user_id`를 서버 측에서 검증합니다.

```text
auth.users (1) ──< workplaces (N)
                     ├──< employment_contracts (N) ──< work_schedules (N)
                     ├──< work_records (N) ──────────< break_records (N)
                     ├──< insurance_statuses (N)
                     └──< pay_periods (N) ──< payroll_calculations (N) >── calculation_rules (1)
                                          └──< actual_payments (N)
```

초기 SQL 스키마 초안은 [supabase/migrations/0001_initial_schema.sql](../supabase/migrations/0001_initial_schema.sql)에 정의되어 있습니다(실제 DB 적용 전 검토용).

---

## 4. 계산 엔진 모듈 경계 (PRD 8.4)

계산 엔진(`web/src/domain/`)은 React 컴포넌트나 Supabase 클라이언트에 직접 의존하지 않는 순수 TypeScript 함수로 구성합니다.

1. `timeValidation`: 출퇴근·휴게 구간 정합성 검증, 날짜 경계 분할(22:00~06:00 야간 구간 구분 등), 휴게 제외 실근로시간(분 단위 정수) 산출
2. `contractResolver`: 특정 근무일/정산기간에 유효한 `EmploymentContract` 버전 및 `WorkSchedule` 매핑
3. `allowanceEngine` *(공식 기준 검증 후 구현)*: 급여 유형별 기본급, 주휴·연장·야간·휴일 가산 중복 방지 및 사업장 규모 적용 여부 판단
4. `deductionEngine` *(공식 기준 검증 후 구현)*: 연도별 `CalculationRule` 버전 기반 4대보험·원천징수 판단 (`모름`/필수정보 누락 시 `incomplete` 반환)
5. `payrollReconciler`: `실제 입금액 - 예상 실수령액` 비교 및 불완전 계산 시 비교 불가 상태 반환

---

## 5. 후속 결정 필요 사항 (`M-03` ~ `M-07` 설계 확인 포인트)

- `M-03`: 일급·월급의 포괄/고정수당 입력 방식(정액 입력 vs 포함 시간 입력)
- `M-04`: 주휴수당 판단용 개근 확인 방식(소정근로일 기준 자동 대조 vs 예외 결근/지각 수동 체크)
- `M-05`: 소득세 원천징수 구분(근로소득 간이세액표 vs 일용근로소득 vs 미확정)
- `M-06`: 탈퇴 시 즉시 삭제 vs 유예기간 정책
- `M-07`: 대시보드 대표 지표 및 월별 달력/목록 기본 탭
