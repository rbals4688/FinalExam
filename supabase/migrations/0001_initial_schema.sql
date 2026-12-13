-- ShiftLog 초기 PostgreSQL 스키마 초안 (PRD 8.1 ~ 8.2 기준)
-- 주의: 설계 검토용 초안이며, 실제 Supabase 프로젝트 연결 및 검증 전까지 자동 실행하지 않습니다.

create extension if not exists "pgcrypto";

-- 1. 사업장 (F-02)
create table if not exists public.workplaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  scale text not null check (scale in ('under_5', 'five_or_more', 'unknown')),
  settlement_start_day smallint check (settlement_start_day between 1 and 31),
  pay_day_of_month smallint check (pay_day_of_month between 1 and 31),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. 근로계약 버전 (F-03)
create table if not exists public.employment_contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workplace_id uuid not null references public.workplaces(id) on delete cascade,
  wage_type text not null check (wage_type in ('hourly', 'daily', 'monthly')),
  base_amount integer not null check (base_amount >= 0),
  effective_from date not null,
  effective_to date,
  daily_standard_minutes integer check (daily_standard_minutes > 0),
  included_allowance_notes text,
  created_at timestamptz not null default now(),
  constraint valid_contract_period check (effective_to is null or effective_to >= effective_from)
);

-- 3. 주간 소정근로 (F-03, 주휴 조건 판단용)
create table if not exists public.work_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contract_id uuid not null references public.employment_contracts(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  scheduled_minutes integer not null check (scheduled_minutes >= 0),
  unique (contract_id, weekday)
);

-- 4. 실제 근무기록 (F-04, F-05, F-06)
create table if not exists public.work_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workplace_id uuid not null references public.workplaces(id) on delete cascade,
  work_date date not null,
  clock_in_at timestamptz not null,
  clock_out_at timestamptz,
  status text not null check (status in ('working', 'on_break', 'completed', 'manual')),
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_work_interval check (clock_out_at is null or clock_out_at > clock_in_at)
);

-- 5. 휴게 구간 (F-04, F-05)
create table if not exists public.break_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  work_record_id uuid not null references public.work_records(id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz,
  constraint valid_break_interval check (end_at is null or end_at > start_at)
);

-- 6. 4대보험 가입 상태 (F-08)
create table if not exists public.insurance_statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workplace_id uuid not null references public.workplaces(id) on delete cascade,
  effective_from date not null,
  national_pension text not null check (national_pension in ('enrolled', 'not_enrolled', 'unknown')),
  health_insurance text not null check (health_insurance in ('enrolled', 'not_enrolled', 'unknown')),
  employment_insurance text not null check (employment_insurance in ('enrolled', 'not_enrolled', 'unknown')),
  created_at timestamptz not null default now()
);

-- 7. 급여 정산기간 (F-07, F-09)
create table if not exists public.pay_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workplace_id uuid not null references public.workplaces(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  payment_date date,
  constraint valid_pay_period check (end_date >= start_date)
);

-- 8. 계산 기준 버전 (부록 A-1)
create table if not exists public.calculation_rules (
  id uuid primary key default gen_random_uuid(),
  rule_version text not null unique,
  effective_from date not null,
  effective_to date,
  source_name text not null,
  source_url text,
  verified_at date,
  rule_payload jsonb not null default '{}'::jsonb
);

-- 9. 급여 계산 결과 (F-07, F-08, F-10)
create table if not exists public.payroll_calculations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pay_period_id uuid not null references public.pay_periods(id) on delete cascade,
  contract_id uuid not null references public.employment_contracts(id),
  rule_version text not null references public.calculation_rules(rule_version),
  status text not null check (status in ('completed', 'estimated', 'incomplete', 'zero_applicable')),
  gross_pay integer,
  deduction_total integer,
  expected_net_pay integer,
  breakdown jsonb not null default '{}'::jsonb,
  unresolved_reasons text[] not null default '{}',
  calculated_at timestamptz not null default now()
);

-- 10. 실제 입금액 (F-09)
create table if not exists public.actual_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pay_period_id uuid not null references public.pay_periods(id) on delete cascade,
  paid_amount integer not null check (paid_amount >= 0),
  paid_date date not null,
  created_at timestamptz not null default now()
);

-- RLS 활성화 및 사용자별 데이터 분리 (F-01, T-15)
alter table public.workplaces enable row level security;
alter table public.employment_contracts enable row level security;
alter table public.work_schedules enable row level security;
alter table public.work_records enable row level security;
alter table public.break_records enable row level security;
alter table public.insurance_statuses enable row level security;
alter table public.pay_periods enable row level security;
alter table public.payroll_calculations enable row level security;
alter table public.actual_payments enable row level security;
alter table public.calculation_rules enable row level security;

create policy "workplaces_owner_only" on public.workplaces
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "contracts_owner_only" on public.employment_contracts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "schedules_owner_only" on public.work_schedules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "work_records_owner_only" on public.work_records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "break_records_owner_only" on public.break_records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "insurance_owner_only" on public.insurance_statuses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "pay_periods_owner_only" on public.pay_periods
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "payroll_calc_owner_only" on public.payroll_calculations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "actual_payments_owner_only" on public.actual_payments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "calculation_rules_read_authenticated" on public.calculation_rules
  for select using (auth.role() = 'authenticated');
