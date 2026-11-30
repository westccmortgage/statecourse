-- The proof is created by two explicit acknowledgments, before authentication.
-- Only its hash is stored. A claimed proof belongs to exactly one student.
create table public.nmls_entry_receipts (
  token_digest text primary key check (token_digest ~ '^[0-9a-f]{64}$'),
  rocs_version text not null,
  document_sha256 text not null check (document_sha256 ~ '^[0-9a-f]{64}$'),
  guide_version text not null,
  acknowledged_at timestamptz not null default now(),
  student_id uuid references public.students(id),
  scope_course text,
  scope_version text,
  requested_enrollment uuid,
  applied_enrollment uuid references public.enrollments(id),
  check ((scope_course is null) = (scope_version is null)),
  check (applied_enrollment is null or student_id is not null)
);
alter table public.nmls_entry_receipts enable row level security;
revoke all on public.nmls_entry_receipts from public, anon, authenticated, service_role;
grant select, insert, update(student_id, applied_enrollment) on public.nmls_entry_receipts to service_role;
create index nmls_entry_student_idx on public.nmls_entry_receipts(student_id, acknowledged_at desc) where student_id is not null;

-- The same explicit acceptance can supply the course-specific receipts once,
-- when it names the course/version the user is actually opening. Locking the
-- receipt keeps two simultaneous enrollments from consuming a single agreement.
create function public.nmls_apply_entry_receipt(p_student uuid, p_enrollment uuid,
  p_rocs text, p_digest text, p_guide text, p_source text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  e public.enrollments%rowtype;
  r public.nmls_entry_receipts%rowtype;
begin
  select en.* into e from public.enrollments en join public.courses c on c.id = en.course_id
    where en.id = p_enrollment and en.student_id = p_student and starts_with(c.product_type::text, 'mortgage_');
  if not found then return false; end if;
  if exists (select 1 from public.nmls_course_rocs_receipts where enrollment_id = e.id
      and rocs_version = p_rocs and document_sha256 = p_digest)
    and exists (select 1 from public.nmls_biosig_instruction_receipts where enrollment_id = e.id
      and guide_version = p_guide) then return true; end if;
  select * into r from public.nmls_entry_receipts where student_id = p_student
    and rocs_version = p_rocs and document_sha256 = p_digest and guide_version = p_guide
    and ((requested_enrollment = e.id) or
      (requested_enrollment is null and scope_course = e.course_id and scope_version = e.course_version))
    and (applied_enrollment is null or applied_enrollment = e.id)
    order by (requested_enrollment is not null) desc, acknowledged_at desc limit 1 for update;
  if not found then return false; end if;
  update public.nmls_entry_receipts set applied_enrollment = e.id where token_digest = r.token_digest;
  insert into public.nmls_course_rocs_receipts (enrollment_id, rocs_version, document_sha256, accepted_at)
    values (e.id, p_rocs, p_digest, r.acknowledged_at) on conflict do nothing;
  insert into public.nmls_biosig_instruction_receipts (enrollment_id, guide_version, source_url, acknowledged_at)
    values (e.id, p_guide, p_source, r.acknowledged_at) on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.nmls_apply_entry_receipt(uuid,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.nmls_apply_entry_receipt(uuid,uuid,text,text,text,text) to service_role;
