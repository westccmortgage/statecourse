import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_STEPS, ROCS_URL, studentDemo } from '../netlify/functions/_lib/biosig/student-demo.mjs';
import { biosigConfig } from '../config/nmls/biosig.mjs';
import { NMLS_TRAINING_COURSE as course } from '../config/nmls-course-identity.mjs';

function fixture(email) {
  const student = { id: 'learner-1', email, firstName: 'Test', lastName: 'Student' };
  const enrollment = { id: 'enrollment-1', student_id: student.id, course_id: course.id,
    course_version: course.version, status: 'active', enrollment_origin: 'training', compliance_credit_eligible: false };
  let consent, pending;
  const successes = [], launched = [];
  const deps = {
    enroll: async id => { assert.equal(id, student.id); return { enrollment }; },
    request: async (path, options) => {
      if (path === 'nmls_demo_runs?on_conflict=enrollment_id') {
        assert.equal(options.body.document_url, ROCS_URL);
        assert.equal(options.body.student_id, student.id);
        assert.equal(options.body.enrollment_id, enrollment.id);
        consent ??= { accepted_at: '2026-11-30T19:00:00Z' };
        return null;
      }
      assert.ok(path.includes('enrollment_id=eq.enrollment-1&student_id=eq.learner-1'));
      if (path.startsWith('nmls_demo_runs?')) return consent ? [consent] : [];
      assert.ok(path.includes('status=eq.verified'));
      return successes.map(d3 => ({ d3 }));
    },
    settings: () => biosigConfig({ BIOSIG_SYSTEM_ID: 'test', BIOSIG_CUSTOMER_ID: 'test',
      BIOSIG_SHARED_CODE: 'sample', BIOSIG_PASS: 'sample', BIOSIG_SALT: 'sample',
      BIOSIG_VECTOR: 'test-vector-1234', BIOSIG_PARTNER: 'sample' }),
    mode: () => 'biosig',
    identifier: async (_config, options) => {
      assert.deepEqual(options, { studentId: student.id, testAccount: true });
      return 'StateCourse-001';
    },
    challenges: { create: async row => { pending = row; return { id: 'test-reference' }; }, fail: async () => {} },
    launch: async (_config, args) => { launched.push(args); return 'https://sandbox.verifyexpress.com/test'; },
  };
  return { call: input => studentDemo(student, input, deps), deps, enrollment, launched,
    answer: () => { assert.ok(pending); successes.push(pending.d3); pending = null; } };
}

test('a new student accepts ROCS and completes eight distinct vendor steps on one enrollment', async () => {
  const f = fixture('new-learner@example.test');
  const status = await f.call({ action: 'status' });
  assert.equal(status.acceptedAt, null);
  assert.equal(status.lessons, null);
  await assert.rejects(f.call({ action: 'launch', step: 'Begin' }), /rules_agreement_required/);
  await assert.rejects(f.call({ action: 'accept', agreed: false, version: '4' }), /rules_agreement_required/);
  const accepted = await f.call({ action: 'accept', agreed: true, version: '4' });
  assert.ok(accepted.acceptedAt);
  await f.call({ action: 'launch', step: 'FinalExam' });
  assert.equal(f.launched.length, 0);
  for (const [, name] of DEMO_STEPS) {
    assert.ok((await f.call({ action: 'launch', step: name })).redirect);
    assert.ok(f.launched.at(-1).includes('&d3=' + name + '&'));
    assert.equal((await f.call({ action: 'status' })).next, name, 'launch alone cannot advance the learner');
    f.answer();
    assert.match((await f.call({ action: 'status' })).lessons, /^\/student\/nmls-training\//);
  }
  const end = await f.call({ action: 'status' });
  assert.equal(end.next, null);
  assert.equal(end.steps.filter(step => step.verified).length, 8);
  assert.equal(f.launched.length, 8);
});

test('enrollment ownership, course scope and a genuine configured vendor launch are required', async () => {
  const f = fixture('another@example.test');
  const original = { ...f.enrollment };
  for (const patch of [{ student_id: 'another' }, { enrollment_origin: 'paid' }, { compliance_credit_eligible: true }]) {
    Object.assign(f.enrollment, original, patch);
    await assert.rejects(f.call({ action: 'status' }), /course_access_unavailable/);
  }
  Object.assign(f.enrollment, original);
  await f.call({ action: 'accept', version: '4', agreed: true });
  f.deps.mode = () => 'off';
  await assert.rejects(f.call({ action: 'launch', step: 'Begin' }), /biosig_not_configured/);
  assert.equal(f.launched.length, 0);
});
