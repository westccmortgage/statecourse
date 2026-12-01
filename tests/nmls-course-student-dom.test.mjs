import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { mountCourse } from '../public/statecourse/student/nmls-course/nmls-course.mjs';
import { executeNmlsTraining, nmlsTrainingPublicError } from '../netlify/functions/_lib/nmls-training-service.mjs';
import { creditReviewPresentation } from '../netlify/functions/_lib/nmls-credit-review.mjs';
import { getNmlsReviewCourse } from '../netlify/functions/_lib/nmls-review-content.mjs';
import { getNmlsDraftFinalDefinition } from '../lib/nmls-final-authoring-content.mjs';
import { NMLS_TRAINING_COURSE as identity } from '../config/nmls-course-identity.mjs';

// What a student sees on the course page before BioSig-ID is launched. The page controller
// and the course service are the real ones; storage, time and the identity status are test
// doubles. This is not browser evidence and contacts neither the database nor BSI.
const domModule = process.env.NMLS_TEST_DOM_MODULE;
test('course page: the student notice, and the BioSig-ID instructions before each launch', {
  skip: domModule ? false : 'Set NMLS_TEST_DOM_MODULE; skipped DOM checks are not passing browser evidence.',
}, async t => {
  const { parseHTML } = await import(pathToFileURL(domModule).href);
  const shell = readFileSync(new URL('../public/statecourse/student/nmls-course/index.html', import.meta.url), 'utf8');
  const course = getNmlsReviewCourse(identity.contentKey), definition = getNmlsDraftFinalDefinition(course.id);
  const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
  const begin = { id: 'begin', d3: 'Begin', label: 'Identity verification before the course' };
  const resuming = { id: 'resuming', d3: 'Resuming', label: 'Identity verification when you return' };

  async function open({ reviewRole, check }) {
    const { document, window: domWindow } = parseHTML(shell), enrollment = randomUUID(), actor = randomUUID(), launched = [];
    Object.defineProperty(document, 'hidden', { value: false, writable: true });
    const events = new EventTarget(), now = 1_790_000_000_000;
    const win = { location: { search: `?enrollment_id=${enrollment}`, replace() {}, assign(url) { launched.push(url); } }, navigator: { onLine: true },
      performance: { now: () => now }, addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events), fetch: async () => new Response('{}') };
    const rpc = async () => ({ enrollmentId: enrollment, studentId: actor, courseId: identity.id, courseVersion: identity.version, reviewRole,
      contentDigest: course.digest, definitionDigest: definition.digest, revision: 0, runtime: null, serverTimeMs: now, event: null });
    // The course endpoint's own presentation step, with real checks switched on.
    const transport = async input => {
      let response; try { response = await executeNmlsTraining(input, actor, { rpc }); } catch (error) { response = nmlsTrainingPublicError(error); }
      const body = creditReviewPresentation(response.body, { NMLS_CREDIT_CHECKPOINTS: 'biosig' });
      if (body?.creditReview) body.creditReview.checkpoints.identity = check ? { available: true, ready: false, last: null, conductRequired: false, instructionsRequired: false, ...check } : null;
      return { status: response.status, body };
    };
    let timer = 0; const schedule = () => ++timer;
    const identityTransport = async (...args) => { launched.push(args[0]); return { status: 200, body: { ready: false, redirect: 'https://sandbox.verifyexpress.com/app/draw' } }; };
    mountCourse({ document, window: win, transport, identityTransport, newId: randomUUID, setTimer: schedule, setPoll: schedule, clearTimer() {}, clearPoll() {} });
    await settle();
    const el = id => document.getElementById(id);
    const click = async node => { node.dispatchEvent(new domWindow.Event('click', { bubbles: true })); await settle(); };
    return { el, click, enrollment, launched };
  }

  await t.test('a student before the first check: instructions shown in full, directly above the launch button', async () => {
    const page = await open({ reviewRole: null, check: { due: begin, beginVerified: false } });
    assert.equal(page.el('courseAudience').textContent, 'NMLS course');
    assert.equal(page.el('courseVersion').textContent, 'Student version');
    assert.match(page.el('courseStatusLine').textContent, /under NMLS review\. NMLS credit is not reported until the course is approved\./);
    assert.equal(page.el('courseFooterNote').textContent, 'Course application 109386.');
    assert.equal(page.el('checkpointPanel').hidden, false); assert.equal(page.el('courseBody').hidden, true, 'no lesson is shown before the check');
    assert.equal(page.el('checkpointPosition').textContent, 'BioSig-ID checkpoint: Begin');
    assert.match(page.el('checkpointBody').textContent, /You will be taken to BioSig-ID to confirm your identity and then returned to this course\./);
    assert.equal(page.el('courseGuide').hidden, false);
    assert.equal(page.el('courseGuide').tagName, 'SECTION', 'instructions are a plain visible block, not a collapsible');
    assert.equal(page.el('courseGuide').querySelector('summary'), null, 'the full help text is never hidden behind a disclosure carrot');
    assert.equal(page.el('identityHelp').hidden, false, 'help points to the NMLS help desk');
    // The rules and the instructions were accepted before entry; nothing is asked twice here.
    assert.equal(page.el('courseConduct').hidden, true); assert.equal(page.el('courseGuideAcknowledgment').hidden, true);
    assert.equal(page.el('identityStart').hidden, false); assert.equal(page.el('identityStart').disabled, false);
    assert.equal(page.el('checkpointContinue').hidden, true, 'no placeholder step exists in real mode');
    await page.click(page.el('identityStart'));
    assert.deepEqual(page.launched, [page.enrollment, 'https://sandbox.verifyexpress.com/app/draw'], 'the page only asks the server and follows its address');
  });

  await t.test('a student at a later check: the same panel, instructions still shown in full on the page', async () => {
    const page = await open({ reviewRole: null, check: { due: resuming, beginVerified: true } });
    assert.equal(page.el('checkpointPanel').hidden, false);
    assert.equal(page.el('checkpointPosition').textContent, 'BioSig-ID checkpoint: Resuming');
    assert.equal(page.el('courseGuide').hidden, false, 'instructions stay fully visible at every later check, never folded');
    assert.equal(page.el('courseGuide').querySelector('summary'), null, 'no disclosure carrot at later checks either');
    assert.equal(page.el('identityStart').hidden, false);
  });

  await t.test('a student reviewer keeps the reviewer notice and takes the same first check', async () => {
    const page = await open({ reviewRole: 'student_reviewer', check: { due: begin, beginVerified: false } });
    assert.equal(page.el('courseAudience').textContent, 'NMLS reviewer access');
    assert.equal(page.el('courseStatusLine').textContent, 'Course application 109386, submitted for NMLS review.');
    assert.equal(page.el('courseFooterNote').textContent, 'Reviewer access for course application 109386.');
    assert.equal(page.el('courseGuide').hidden, false); assert.equal(page.el('identityStart').hidden, false);
  });

  await t.test('the open review version has no identity step', async () => {
    const page = await open({ reviewRole: 'regulator_reviewer', check: null });
    assert.equal(page.el('courseAudience').textContent, 'NMLS reviewer access');
    assert.equal(page.el('courseVersion').textContent, 'Open review version');
    assert.equal(page.el('checkpointPanel').hidden, true);
  });
});
