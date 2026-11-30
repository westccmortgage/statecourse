-- Each enrollment identifies its student, course and course version.
-- A receipt records an explicit acknowledgment of the displayed instructions.
create table public.nmls_biosig_instruction_receipts (
  enrollment_id uuid not null references public.enrollments(id),
  guide_version text not null check (guide_version = '2026-11-30'),
  source_url text not null check (source_url = 'https://setup.biosig-id.com/portal/en/kb/articles/nmls-first-time-enrollment'),
  acknowledged_at timestamptz not null default now(),
  primary key (enrollment_id, guide_version)
);
alter table public.nmls_biosig_instruction_receipts enable row level security;
revoke all on public.nmls_biosig_instruction_receipts from public, anon, authenticated, service_role;
grant select, insert on public.nmls_biosig_instruction_receipts to service_role;
