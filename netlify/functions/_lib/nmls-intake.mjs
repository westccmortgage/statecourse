import { createHash, randomBytes } from 'node:crypto';
import { NMLS_TRAINING_COURSE as course } from '../../../config/nmls-course-identity.mjs';
import { nmlsContext, uuid } from '../../../public/statecourse/student/nmls-instructions/paths.mjs';
import { dbRequest, rpc } from './db.mjs';
export const GUIDE_VERSION = '2026-11-30';
export const GUIDE_SOURCE = 'https://setup.biosig-id.com/portal/en/kb/articles/nmls-first-time-enrollment';
export const ROCS_DIGEST = '571f651c690988c9b5e0c7c5c698a708604a66b43a500a7e9217d33214d3fc55';

const table = 'nmls_entry_receipts';
const versions = 'rocs_version=eq.4&document_sha256=eq.' + ROCS_DIGEST + '&guide_version=eq.' + GUIDE_VERSION;
const name = '__Host-sc_nmls_read';
const lifetime = 86400;
const hash = value => createHash('sha256').update(value).digest('hex');
export const intakeCookie = (value = '') => name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (value ? lifetime : 0);

function browserToken(event) {
  return /(?:^|;\s*)__Host-sc_nmls_read=([a-zA-Z0-9_-]{43})(?:;|$)/.exec(event.headers?.cookie || '')?.[1];
}

function pendingFilter(event) {
  const token = browserToken(event);
  if (!token) return null;
  const cutoff = new Date(Date.now() - lifetime * 1000).toISOString();
  return table + '?token_digest=eq.' + hash(token) + '&student_id=is.null&acknowledged_at=gte.' + cutoff + '&' + versions;
}

export async function hasPending(event, request = dbRequest, forRegistration = false) {
  const filter = pendingFilter(event);
  return Boolean(filter && (await request(filter + (forRegistration ? '&registration_digest=is.null' : '') + '&select=acknowledged_at'))[0]);
}

function registrationHash(event, email) {
  return hash(browserToken(event) + '/' + String(email || '').trim().toLowerCase());
}

function allowedEmail(digest) {
  return '&or=(registration_digest.is.null,registration_digest.eq.' + digest + ')';
}

export async function reserveRegistration(event, input, request = dbRequest) {
  if (!nmlsContext(input?.returnTo) && !/^nmls-/.test(input?.courseId)) return;
  if (typeof input.email !== 'string' || !/^\S+@\S+\.\S+$/.test(input.email.trim())) {
    throw Object.assign(new Error('invalid_registration'), {statusCode:400});
  }
  const filter = pendingFilter(event);
  const digest = registrationHash(event, input.email);
  const rows = filter && await request(filter + allowedEmail(digest) + '&select=acknowledged_at', {
    method:'PATCH', prefer:'return=representation', body:{registration_digest:digest},
  });
  if (!rows?.length) throw Object.assign(new Error('nmls_instructions_required'), {statusCode:428});
}

export async function claimIntake(event, studentId, email, request = dbRequest) {
  const filter = pendingFilter(event);
  if (!filter || !uuid(studentId)) return false;
  const rows = await request(filter + allowedEmail(registrationHash(event, email)) + '&select=acknowledged_at', { method:'PATCH', prefer:'return=representation', body:{student_id:studentId} });
  return Boolean(rows?.length);
}

export async function recordIntake(input, studentId = null, request = dbRequest) {
  const scope = nmlsContext(input?.next);
  if (!scope || input.rules !== true || input.guide !== true || input.rocsVersion !== '4' || input.guideVersion !== GUIDE_VERSION) {
    throw Object.assign(new Error('both_acknowledgments_required'), { statusCode:400 });
  }
  const token = randomBytes(32).toString('base64url');
  await request(table, {method:'POST', prefer:'return=minimal', body:{
    token_digest:hash(token), rocs_version:'4', document_sha256:ROCS_DIGEST, guide_version:GUIDE_VERSION,
    student_id:studentId, scope_course:scope.national ? course.id : null, scope_version:scope.national ? course.version : null,
    requested_enrollment:scope.enrollmentId || null,
  }});
  return token;
}

export async function accountAcknowledged(studentId, request = dbRequest) {
  const rows = await request(table + '?student_id=eq.' + encodeURIComponent(studentId) + '&' + versions + '&select=acknowledged_at&limit=1');
  return Boolean(rows?.length);
}

export async function ownsMortgageEnrollment(studentId, enrollmentId) {
  const rows = await dbRequest('enrollments?id=eq.' + encodeURIComponent(enrollmentId) +
    '&student_id=eq.' + encodeURIComponent(studentId) + '&select=course:courses!inner(product_type)&limit=1');
  return rows[0]?.course?.product_type?.startsWith('mortgage_') === true;
}

export async function courseAcknowledged(studentId, enrollmentId, run = rpc) {
  if (!uuid(enrollmentId)) return false;
  return await run('nmls_apply_entry_receipt', {p_student:studentId, p_enrollment:enrollmentId, p_rocs:'4',
    p_digest:ROCS_DIGEST, p_guide:GUIDE_VERSION, p_source:GUIDE_SOURCE}) === true;
}

// Apply the document check after the course service has validated its request
// and before its first database operation can read lessons or change progress.
export function afterIntake(check, operation) {
  let acceptance;
  return async (name, args) => {
    acceptance ||= check(args);
    if (!await acceptance) throw Object.assign(new Error('nmls_instructions_required'), {statusCode:428});
    return operation(name, args);
  };
}

export async function checkAccountEntry(event, returnTo, email) {
  if (!nmlsContext(returnTo)) return;
  const filter = pendingFilter(event);
  const scope = email ? allowedEmail(registrationHash(event, email)) : '&registration_digest=is.null';
  if (!filter || !(await dbRequest(filter + scope + '&select=acknowledged_at'))[0]) {
    throw Object.assign(new Error('nmls_instructions_required'), {statusCode:428});
  }
}
