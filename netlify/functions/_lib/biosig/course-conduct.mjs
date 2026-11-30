import { dbRequest } from '../db.mjs';

const table = 'nmls_course_rocs_receipts';
const digest = '571f651c690988c9b5e0c7c5c698a708604a66b43a500a7e9217d33214d3fc55';

export async function courseConductAccepted(enrollmentId) {
  const rows = await dbRequest(table + '?enrollment_id=eq.' + encodeURIComponent(enrollmentId) +
    '&rocs_version=eq.4&document_sha256=eq.' + digest + '&select=accepted_at&limit=1');
  return Boolean(rows[0]?.accepted_at);
}

export async function recordCourseConduct(enrollmentId) {
  await dbRequest(table + '?on_conflict=enrollment_id,rocs_version', { method: 'POST',
    prefer: 'resolution=ignore-duplicates,return=minimal',
    body: { enrollment_id: enrollmentId, rocs_version: '4', document_sha256: digest } });
}
