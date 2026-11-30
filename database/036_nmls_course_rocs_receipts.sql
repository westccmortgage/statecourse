-- The enrollment pins the student, course and version. Only the course service
-- can record the student's explicit agreement. Demo runs have separate records.
create table public.nmls_course_rocs_receipts (
  enrollment_id uuid not null references public.enrollments(id),
  rocs_version text not null check (rocs_version = '4'),
  document_sha256 text not null check (document_sha256 = '571f651c690988c9b5e0c7c5c698a708604a66b43a500a7e9217d33214d3fc55'),
  accepted_at timestamptz not null default now(),
  primary key (enrollment_id, rocs_version)
);
alter table public.nmls_course_rocs_receipts enable row level security;
revoke all on public.nmls_course_rocs_receipts from public, anon, authenticated, service_role;
grant select, insert on public.nmls_course_rocs_receipts to service_role;
