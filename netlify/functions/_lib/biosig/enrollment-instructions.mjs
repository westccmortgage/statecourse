import { dbRequest } from '../db.mjs';

const table = 'nmls_biosig_instruction_receipts';
export const GUIDE_VERSION = '2026-11-30';
const source = 'https://setup.biosig-id.com/portal/en/kb/articles/nmls-first-time-enrollment';

export async function instructionsAcknowledged(enrollmentId, request = dbRequest) {
  const rows = await request(table + '?enrollment_id=eq.' + encodeURIComponent(enrollmentId) +
    '&guide_version=eq.' + GUIDE_VERSION + '&select=acknowledged_at&limit=1');
  return Boolean(rows[0]?.acknowledged_at);
}

export async function acknowledgeInstructions(enrollmentId, request = dbRequest) {
  await request(table + '?on_conflict=enrollment_id,guide_version', {
    method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal',
    body: { enrollment_id: enrollmentId, guide_version: GUIDE_VERSION, source_url: source },
  });
}
