import { mountTrainingWorkspace } from '../nmls-training/nmls-training.mjs';
import { postTraining } from '../nmls-training/training-client.mjs';
import { checkpointsAfterModules, checkpointsBeforeFinal, checkpointsOnOpen, placeholderCopy } from './checkpoint-flow.mjs';

// The course uses its own endpoint, which enforces the identity checks for everyone on
// the student version: the student reviewers and a student's own enrollment.
export const postCourse = (input, fetcher = globalThis.fetch) => postTraining(input, (url, init) => fetcher('/api/student/nmls/course', init));

export const COURSE_WORDING = Object.freeze({
  route: '/student/nmls-course/',
  messages: Object.freeze({
    nmls_course_review_access_required: 'This course version is available to NMLS reviewer accounts only.',
    nmls_identity_check_required: 'Identity verification is required before the course can continue.',
    nmls_identity_check_unavailable: 'Identity verification is not available right now, so the course cannot continue yet.',
    nmls_training_phase_conflict: 'The course stage changed. Reload saved progress.',
    nmls_training_access_denied: 'This enrollment is unavailable or inactive. Contact StateCourse if you need access restored.',
    nmls_training_content_changed: 'This course version needs staff review. Your saved progress has not been replaced.',
    unit_requirements_unmet: 'Work through the lesson and answer its question. The displayed lesson time must also be reached.',
    enrollment_required: 'Open this course from My StateCourse using your own enrollment.',
  }),
  resumePrompt: 'Saved progress loaded. Choose “Start or resume course” to continue on this device.',
  saved: 'Progress saved. Lesson time is recorded when the lesson is completed.',
  loading: 'Loading your saved course…', saving: 'Saving course activity…',
  offline: 'You are offline. The course is paused. Reconnect, reconcile any pending action, then resume explicitly.',
  loggedOut: 'Course paused. Saved lessons remain available.',
  passedStatus: 'Course lessons and final examination completed and saved.',
  staffStatus: 'Your final examination results are saved. Staff review is required before any further attempt.',
  readOnlyStatus: 'Open review version. Browsing does not record study time, answers or completion.',
  readOnlyNotice: 'Open review version of the course. Every lesson and module quiz can be opened in any order. Answer keys and the final examination bank are not shown here.',
  rulesLabel: 'Final examination rules',
  resumeButton: 'Start or resume course', resumeAssessmentButton: 'Continue final examination',
  modulesPassed: 'module quizzes passed', remediationTag: 'assigned review', unitMinutes: 'min',
  moduleLine: 'Module quiz',
  quizHeading: 'Module quiz', quizIntro: 'A score of 80% is required to continue.', quizSubmit: 'Submit module quiz',
  assessmentHeading: 'Final examination', assessmentIntro: 'Submission is final.', assessmentSubmit: 'Submit final examination',
  unitClock: 'lesson time',
  completeUnit: 'Complete lesson',
  unitReady: 'The question and lesson time are recorded. Save this lesson to continue.',
  unitPending: 'Lesson time is recorded when the lesson is completed.',
  quizPassed: 'Module quiz passed',
  resultLabel: 'Final examination result',
  sourceDoneTitle: 'Lessons and module quizzes finished',
  sourceDoneHelp: 'Your work is saved. Continue to the final examination.',
  startAssessment: 'Start final examination', startSecondAssessment: 'Start second final examination',
  passedTitle: 'Course completed',
  passedHelp: 'Your lessons, module quizzes and passing final examination result are saved.',
  staffHelp: 'Two final examinations have been submitted. A third attempt is not available. Contact StateCourse through My StateCourse for help; your work remains saved.',
});

// Asks the server to start the BioSig-ID check that is owed. The server chooses the
// checkpoint and returns where BSI wants the student sent; this page decides nothing.
export async function startIdentityCheck(enrollmentId, inSession = false, fetcher = globalThis.fetch, agreedToRocsVersion, instructionsReadVersion) {
  const response = await fetcher('/api/student/nmls/identity-check', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ enrollmentId, inSession, agreedToRocsVersion, instructionsReadVersion }), signal: AbortSignal.timeout(25000) });
  const body = await response.json().catch(() => null);
  return { status: response.status, body: body && typeof body === 'object' && !Array.isArray(body)
    ? body : { error: 'biosig_launch_response_unreadable' } };
}

const IDENTITY_ERRORS = ['nmls_identity_check_required', 'nmls_identity_check_unavailable'];
const HELP = 'For help with identity verification, contact the NMLS help desk.';

export function mountCourse({ document: doc = globalThis.document, window: win = globalThis.window, transport = postCourse, identityTransport = startIdentityCheck, ...rest } = {}) {
  const el = id => doc.getElementById(id);
  let mode = 'off', sequence = [], queue = [], opened = false, passedBefore = null, finalCleared = false, workspace = null;
  let identity = null, identityOwed = false, identityNote = '', enrollmentId = null, pausing = false;
  let launching = false;
  let guideWasOpen;
  // True once study has actually run on this page. A checkpoint reached after that is part
  // of the sitting; one met on arrival is a return, which BSI is told as "Resuming-…".
  let studiedHere = false;
  // Pausing redraws the workspace, which reports the same view again. Without this guard
  // a checkpoint raised during a redraw would pause, redraw and raise itself forever.
  const pauseStudy = () => { if (pausing) return; pausing = true; try { workspace?.pause(); } finally { pausing = false; } };
  const step = id => sequence.find(item => item.id === id);
  const needsAcknowledgment = () => (identity?.conductRequired === true && !el('courseRocsAgree').checked) ||
    (identity?.instructionsRequired === true && !el('guideAgree').checked);
  // Real BioSig-ID mode. The panel only explains and sends the student to BSI; whether
  // the course continues is decided by the server after BSI's own callback.
  function showIdentity() {
    el('checkpointPanel').hidden = !identityOwed; el('courseBody').hidden = identityOwed;
    el('checkpointContinue').hidden = true; el('identityStart').hidden = !identityOwed;
    el('courseConduct').hidden = !identityOwed || identity?.conductRequired !== true;
    const needsGuide = identity?.instructionsRequired === true;
    // Until the first check has been verified the student is about to create a BioSig-ID
    // password, so the first-time enrollment instructions are shown open, directly above
    // the button that launches BioSig-ID. At every later check they stay on the page,
    // folded, one click away.
    const guideOpen = needsGuide || (identity?.due?.id === 'begin' && identity?.beginVerified !== true);
    el('courseGuide').hidden = !identityOwed;
    el('courseGuideAcknowledgment').hidden = !identityOwed || !needsGuide;
    if (guideOpen !== guideWasOpen) {
      el('courseGuide').toggleAttribute('open', guideOpen);
      guideWasOpen = guideOpen;
    }
    el('identityHelp').hidden = !identityOwed || !el('courseContact').hidden;
    if (!identityOwed) return;
    const due = identity?.due, failed = identity?.last?.status === 'failed';
    el('checkpointPosition').textContent = due?.d3 ? `BioSig-ID checkpoint: ${due.d3}` : 'BioSig-ID checkpoint';
    el('checkpointTitle').textContent = 'Identity verification';
    el('checkpointBody').textContent = `${due?.label || 'Identity verification is required'}. You will be taken to BioSig-ID to confirm your identity and then returned to this course.`;
    el('checkpointStatus').textContent = identityNote || (identity?.available === false ? `Identity verification is not available right now, so the course cannot continue yet. ${HELP}`
      : failed ? `The last identity check was not successful. You can try again. ${HELP}` : HELP);
    el('identityStart').disabled = launching || identity?.available === false || needsAcknowledgment();
  }
  async function beginIdentity() {
    if (launching || needsAcknowledgment()) return;
    launching = true; el('courseContact').hidden = true; identityNote = 'Contacting BioSig-ID…'; showIdentity();
    try {
      const version = identity?.conductRequired && el('courseRocsAgree').checked ? '4' : undefined;
      const guide = identity?.instructionsRequired && el('guideAgree').checked ? el('guideAgree').value : undefined;
      const { status, body } = await identityTransport(enrollmentId, studiedHere, undefined, version, guide);
      if (status === 200 && body.ready === true) { identityOwed = false; identityNote = ''; showIdentity(); workspace?.client.open(enrollmentId); return; }
      if (status === 200 && typeof body.redirect === 'string' && body.redirect.startsWith('https://')) { win.location.assign(body.redirect); return; }
      if (body.error === 'nmls_rocs_required') identity = { ...identity, conductRequired: true };
      if (body.error === 'biosig_instructions_required') identity = { ...identity, instructionsRequired: true };
      if (['biosig_course_configuration_invalid','biosig_launch_response_unreadable'].includes(body.error)) {
        identityNote = 'Please contact StateCourse. This course has been misconfigured.';
        el('courseContact').hidden = false;
        return;
      }
      identityNote = body.error === 'nmls_rocs_required' ? 'Read and accept the Rules of Conduct to continue.'
        : body.error === 'biosig_instructions_required' ? 'Read and acknowledge the BioSig-ID first-time enrollment instructions to continue.'
        : body.error === 'biosig_request_declined' ? 'Your identity check could not be completed. The NMLS BioSig-ID Help Desk can help.'
        : body.error === 'nmls_id_required' ? 'Add your NMLS ID in My StateCourse first. BioSig-ID identifies you by that number.'
        : `Identity verification could not be started. You can try again. ${HELP}`;
    } catch { identityNote = `Identity verification could not be started. Check your connection and try again. ${HELP}`; }
    finally { launching = false; showIdentity(); }
  }
  function show() {
    if (mode === 'biosig') { showIdentity(); return; }
    el('identityStart').hidden = true; el('checkpointContinue').hidden = false;
    const current = queue.length ? step(queue[0]) : null;
    el('checkpointPanel').hidden = !current; el('courseBody').hidden = Boolean(current);
    if (!current) return;
    const copy = placeholderCopy(current);
    el('checkpointTitle').textContent = copy.title; el('checkpointBody').textContent = copy.body; el('checkpointStatus').textContent = copy.status;
    el('checkpointPosition').textContent = `Checkpoint ${sequence.indexOf(current) + 1} of ${sequence.length}`;
  }
  function raise(found) {
    if (mode !== 'placeholder' || !found.length) return;
    queue.push(...found.filter(id => !queue.includes(id)));
    // A checkpoint interrupts study, so the study session is paused rather than left
    // counting lesson time behind the placeholder.
    pauseStudy(); show();
  }
  // Who the notice above the course is written for. A student is told plainly that the
  // course application is still under review and that no NMLS credit is reported yet.
  function showAudience(student) {
    const set = (id, text) => { const node = el(id); if (node) node.textContent = text; };
    set('courseAudience', student ? 'NMLS course' : 'NMLS reviewer access');
    set('courseStatusLine', student ? 'Course application 109386 is under NMLS review. NMLS credit is not reported until the course is approved.'
      : 'Course application 109386, submitted for NMLS review.');
    set('courseFooterNote', student ? 'Course application 109386.' : 'Reviewer access for course application 109386.');
  }
  function onView(view) {
    if (pausing) return;
    const s = view.snapshot, review = s?.creditReview;
    if (s?.progress?.sessionId) studiedHere = true;
    enrollmentId = view.enrollmentId || enrollmentId;
    if (mode === 'biosig' && IDENTITY_ERRORS.includes(view.error)) {
      identityOwed = true; if (view.error === 'nmls_identity_check_unavailable') identity = { ...identity, available: false };
      pauseStudy(); showIdentity(); return;
    }
    if (!review) return;
    showAudience(review.audience === 'student');
    mode = ['placeholder', 'biosig'].includes(review.checkpoints?.mode) ? review.checkpoints.mode : 'off'; sequence = review.checkpoints?.sequence || [];
    if (mode === 'biosig') {
      el('courseVersion').textContent = review.version === 'open' ? 'Open review version' : 'Student version';
      el('checkpointMap').hidden = true;
      if (review.checkpoints.identity !== undefined) {
        identity = review.checkpoints.identity;
        // Shown up front while lessons are in progress and the owed check is not yet passed.
        identityOwed = Boolean(identity) && (identity.conductRequired || identity.instructionsRequired || !identity.ready) && ['not_started', 'source', 'remediation'].includes(s.phase);
      }
      showIdentity(); return;
    }
    el('courseVersion').textContent = review.version === 'open' ? 'Open review version' : 'Student version';
    el('checkpointMap').hidden = mode !== 'placeholder';
    if (mode === 'placeholder' && !el('checkpointList').children.length)
      el('checkpointList').replaceChildren(...sequence.map(item => Object.assign(doc.createElement('li'), { textContent: item.kind === 'biosig' ? `BioSig-ID “${item.d3}”: ${item.label}` : item.label })));
    const passed = s.phase === 'source' ? s.progress?.passedModuleIds || [] : null;
    if (!opened) { opened = true; passedBefore = passed; raise(checkpointsOnOpen(s, sequence)); return; }
    const before = passedBefore; if (passed) passedBefore = passed;
    if (passed && before) raise(checkpointsAfterModules(before, passed, sequence));
  }
  function beforePhaseAction(action) {
    if (mode !== 'placeholder' || action !== 'issue_assessment') return true;
    if (finalCleared) { finalCleared = false; return true; }
    queue.push(...checkpointsBeforeFinal(sequence)); finalCleared = true; show();
    return false;
  }
  el('checkpointContinue').addEventListener('click', () => { queue.shift(); show(); });
  el('identityStart').addEventListener('click', beginIdentity);
  el('courseRocsAgree').addEventListener('change', showIdentity);
  el('guideAgree').addEventListener('change', showIdentity);
  workspace = mountTrainingWorkspace({ document: doc, window: win, transport, wording: COURSE_WORDING,
    title: '8 Hour SAFE Comprehensive: 2026 Mortgage Continuing Education', onView, beforePhaseAction, ...rest });
  return { workspace, pending: () => [...queue] };
}
export async function openAssignedCourse({ doc = document, location = window.location, fetcher = fetch } = {}) {
  const status = doc.getElementById('syncStatus');
  status.textContent = 'Opening your mortgage course…';
  try {
    const response = await fetcher('/api/student/nmls/course', { method: 'POST', credentials: 'same-origin',
      cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation: 'entry' }) });
    if (response.status === 428) {
      location.replace('/student/nmls-instructions/?next=%2Fstudent%2Fnmls-course%2F');
      return;
    }
    if (response.status === 401) {
      location.replace('/student/sign-in/?return_to=%2Fstudent%2Fnmls-course%2F');
      return;
    }
    const { href } = await response.json();
    if (!response.ok || !(href === '/student/' ||
        /^\/student\/nmls-(course|training)\/\?enrollment_id=[a-f0-9-]{36}$/i.test(href))) throw Error();
    location.replace(href);
  } catch {
    status.textContent = 'Your course could not be opened. Refresh to try again or open My StateCourse.';
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (new URLSearchParams(window.location.search).has('enrollment_id')) mountCourse();
  else openAssignedCourse();
}
