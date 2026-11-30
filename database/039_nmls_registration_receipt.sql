-- Constrain one anonymous acknowledgment to the same prospective registration
-- on retry. The digest includes the private browser token and never stores an email.
alter table public.nmls_entry_receipts add column registration_digest text
  check (registration_digest is null or registration_digest ~ '^[0-9a-f]{64}$');
grant update(registration_digest) on public.nmls_entry_receipts to service_role;
