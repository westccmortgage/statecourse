-- The demonstration records acknowledgments and vendor responses independently of
-- coursework, instructional time, assessments and credit-bearing records.
begin;
create table public.nmls_demo_runs (
  enrollment_id uuid primary key references public.enrollments(id),
  student_id uuid not null references public.students(id),
  course_id text not null check (course_id = 'nmls-ce-2026-comprehensive-8'),
  course_version text not null,
  rocs_version text not null check (rocs_version = '4'),
  document_url text not null,
  accepted_at timestamptz not null default now(),
  unique (enrollment_id, student_id)
);
create table public.nmls_demo_challenges (
  like public.nmls_identity_challenges including defaults including constraints,
  primary key (id),
  foreign key (enrollment_id, student_id) references public.nmls_demo_runs(enrollment_id, student_id)
);
create unique index nmls_demo_one_pending on public.nmls_demo_challenges(enrollment_id) where status = 'pending';
create unique index nmls_demo_one_verified on public.nmls_demo_challenges(enrollment_id, d3) where status = 'verified';
create trigger nmls_demo_check_transition before update or delete on public.nmls_demo_challenges
  for each row execute function public.nmls_identity_challenge_guard();
alter table public.nmls_demo_runs enable row level security;
alter table public.nmls_demo_challenges enable row level security;
revoke all on public.nmls_demo_runs, public.nmls_demo_challenges from public, anon, authenticated, service_role;
grant select, insert on public.nmls_demo_runs, public.nmls_demo_challenges to service_role;
grant update (status, completed_at, consumed_at) on public.nmls_demo_challenges to service_role;
commit;
