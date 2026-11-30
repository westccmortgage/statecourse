import { NMLS_TRAINING_COURSE as course } from '../../../../config/nmls-course-identity.mjs';
import { nmlsCheckpointMode } from '../../../../config/nmls/credit-review.mjs';
import { biosigConfig } from '../../../../config/nmls/biosig.mjs';
import { dbRequest, rpc } from '../db.mjs';
import { createChallengeStore } from './checkpoints.mjs';
import { resolveBiosigUid } from './identifier.mjs';
import { buildNmlsArgumentString, readBiosigCourse, requestBiosigRedirect, vendorRefusalCode } from './sso.mjs';
import { isMortgageDemoUser } from '../nmls-course-entry.mjs';
import { GUIDE_VERSION, acknowledgeInstructions, instructionsAcknowledged } from './enrollment-instructions.mjs';

export const ROCS_URL = 'https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/pdf/Rules_of_Conduct_for_NMLS_Education_V4.pdf';
export const DEMO_STEPS = Object.freeze([
  ['begin', 'Begin'], ['resuming', 'Resuming'], ['middle_1', 'Middle#1'],
  ['middle_1', 'Resuming-Middle#1'], ['middle_2', 'Middle#2'],
  ['middle_2', 'Resuming-Middle#2'], ['final_exam', 'FinalExam'], ['final_exam', 'Resuming-FinalExam'],
]);

const fail = (message, statusCode) => { throw Object.assign(new Error(message), { statusCode }); };

export async function studentDemo(student, input, {
  enroll = id => rpc('nmls_training_enroll', { p_student_id: id }),
  request = dbRequest, challenges = createChallengeStore({ demonstration: true }),
  settings = biosigConfig, mode = nmlsCheckpointMode, identifier = resolveBiosigUid,
  launch = requestBiosigRedirect,
} = {}) {
  if (!isMortgageDemoUser(student)) fail('demo_access_restricted', 403);
  const { action } = input;
  if (!['status', 'accept', 'launch'].includes(action)) fail('invalid_request', 400);
  const { enrollment } = await enroll(student.id);
  if (!enrollment || enrollment.student_id !== student.id || enrollment.course_id !== course.id ||
      enrollment.course_version !== course.version || enrollment.status !== 'active' ||
      enrollment.enrollment_origin !== 'training' || enrollment.compliance_credit_eligible !== false) {
    fail('course_access_unavailable', 403);
  }
  const enrollmentId = enrollment.id;
  const scope = 'enrollment_id=eq.' + encodeURIComponent(enrollmentId) + '&student_id=eq.' + encodeURIComponent(student.id);
  const readRules = () => request('nmls_demo_runs?' + scope + '&rocs_version=eq.4&select=accepted_at&limit=1');
  let [consent] = await readRules();
  const completed = consent
    ? await request('nmls_demo_challenges?' + scope + '&status=eq.verified&select=d3')
    : [];
  const verified = new Set(completed.map(row => row.d3));
  const next = DEMO_STEPS.find(([, name]) => !verified.has(name));
  let instructionsRequired = !verified.has('Begin') && !await instructionsAcknowledged(enrollmentId, request);
  if (action === 'accept') {
    if (!consent && (input.version !== '4' || input.agreed !== true)) fail('rules_agreement_required', 400);
    if (instructionsRequired && input.instructionsReadVersion !== GUIDE_VERSION) fail('biosig_instructions_required', 409);
    if (!consent) {
      await request('nmls_demo_runs?on_conflict=enrollment_id', { method: 'POST',
        prefer: 'resolution=ignore-duplicates,return=minimal',
        body: { student_id: student.id, enrollment_id: enrollmentId, course_id: course.id,
          course_version: course.version, rocs_version: '4', document_url: ROCS_URL } });
      [consent] = await readRules();
    }
    if (instructionsRequired) {
      await acknowledgeInstructions(enrollmentId, request);
      instructionsRequired = false;
    }
  }
  const result = { acceptedAt: consent?.accepted_at || null, instructionsRequired,
    steps: DEMO_STEPS.map(([, name]) => ({ name, verified: verified.has(name) })),
    next: next?.[1] || null,
    lessons: verified.has('Begin') ? (enrollment.review_role ? '/student/nmls-course/' : course.studentRoute) +
      '?enrollment_id=' + encodeURIComponent(enrollmentId) + '&from=biosig-demo' : null };
  if (action !== 'launch') return result;
  if (!consent) fail('rules_agreement_required', 409);
  // A stale tab cannot silently start a different step, even after a successful callback.
  if (!next || next[1] !== input.step) return result;
  if (instructionsRequired) fail('biosig_instructions_required', 409);
  const config = settings();
  if (mode() !== 'biosig' || !config.ready) fail('biosig_not_configured', 503);
  const uid = await identifier(config, { studentId: student.id, testAccount: true });
  if (!uid) fail('biosig_identifier_unavailable', 503);
  const metadata = await readBiosigCourse(enrollment.course_id, enrollment.course_version, request);
  const challenge = await challenges.create({ enrollmentId, studentId: student.id, checkpoint: next[0], d3: next[1], uid });
  try {
    const args = buildNmlsArgumentString(config, { email: student.email, firstName: student.firstName,
      lastName: student.lastName, course: metadata, uid, d3: next[1], challengeId: challenge.id });
    return { ...result, redirect: await launch(config, args) };
  } catch (error) {
    await challenges.fail(challenge.id).catch(() => {});
    const hoursDeclined = error.message === 'biosig_course_hours_declined';
    const vendorCode = vendorRefusalCode(error);
    console.error('BioSig demonstration launch failed', { step: next[1], challenge: challenge.id,
      reason: hoursDeclined ? 'course_hours_declined' : vendorCode ? 'vendor_declined' : 'launch_unavailable', vendorCode });
    if (hoursDeclined) fail('biosig_course_configuration_invalid', 409);
    if (vendorCode) fail('biosig_request_declined', 409);
    fail('biosig_launch_unavailable', 503);
  }
}
