import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_STEPS, ROCS_URL, studentDemo } from '../netlify/functions/_lib/biosig/student-demo.mjs';
import { biosigConfig } from '../config/nmls/biosig.mjs';
import { NMLS_TRAINING_COURSE as course } from '../config/nmls-course-identity.mjs';
import { mortgageCourseDestination } from '../netlify/functions/_lib/nmls-course-entry.mjs';

function fixture(email, { rulesAccepted = false, successes = [] } = {}) {
  const student = { id: 'learner-1', email, email_confirmed_at: '2026-11-30', firstName: 'Test', lastName: 'Student' };
  const enrollment = { id: 'enrollment-1', student_id: student.id, course_id: course.id,
    course_version: course.version, status: 'active', enrollment_origin: 'training', compliance_credit_eligible: false };
  let consent = rulesAccepted ? { accepted_at: '2026-11-29T19:00:00Z' } : null, pending;
  const launched = [], acknowledgments = [];
  const deps = {
    enroll: async id => { assert.equal(id, student.id); return { enrollment }; },
    request: async (path, options) => {
      if (path.startsWith('regulatory_course_versions?')) {
        assert.ok(path.includes('course_id=eq.' + course.id + '&version=eq.' + course.version));
        return [{ required_hours: '8.00', approval_number: null, title: null, application_id: null }];
      }
      if (path.startsWith('nmls_biosig_instruction_receipts?')) {
        if (options?.method === 'POST') {
          assert.equal(options.body.enrollment_id, enrollment.id);
          assert.equal(options.body.guide_version, '2026-11-30');
          acknowledgments.push({ acknowledged_at: '2026-11-30T19:00:00Z' });
          return null;
        }
        assert.ok(path.includes('enrollment_id=eq.enrollment-1&guide_version=eq.2026-11-30'));
        return acknowledgments;
      }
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
  return { call: input => studentDemo(student, input, deps), deps, enrollment, launched, acknowledgments,
    answer: () => { assert.ok(pending); successes.push(pending.d3); pending = null; } };
}

for (const email of ['eight_test_1@statecourse.com', 'eight_test_2@statecourse.com']) {
  test(email + ' starts at zero, accepts ROCS and completes eight distinct steps on one isolated test enrollment', async () => {
    const f = fixture(email);
    const status = await f.call({ action: 'status' });
    assert.equal(status.acceptedAt, null);
    assert.equal(status.next, 'Begin'); assert.equal(status.steps.filter(item => item.verified).length, 0);
    assert.equal(status.lessons, null);
    await assert.rejects(f.call({ action: 'launch', step: 'Begin' }), /rules_agreement_required/);
    await assert.rejects(f.call({ action: 'accept', agreed: false, version: '4' }), /rules_agreement_required/);
    await assert.rejects(f.call({ action: 'accept', agreed: true, version: '4' }), /biosig_instructions_required/);
    const accepted = await f.call({ action: 'accept', agreed: true, version: '4', instructionsReadVersion: '2026-11-30' });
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
    assert.equal(f.acknowledgments.length, 1);
  });
}

test('enrollment ownership, course scope and a genuine configured vendor launch are required', async () => {
  const f = fixture('EIGHT_TEST_2@STATECOURSE.COM');
  const original = { ...f.enrollment };
  for (const patch of [{ student_id: 'another' }, { enrollment_origin: 'paid' }, { compliance_credit_eligible: true }]) {
    Object.assign(f.enrollment, original, patch);
    await assert.rejects(f.call({ action: 'status' }), /course_access_unavailable/);
  }
  Object.assign(f.enrollment, original);
  await f.call({ action: 'accept', version: '4', agreed: true, instructionsReadVersion: '2026-11-30' });
  f.deps.mode = () => 'off';
  await assert.rejects(f.call({ action: 'launch', step: 'Begin' }), /biosig_not_configured/);
  assert.equal(f.launched.length, 0);
});

test('existing demo enrollments keep their progress without receiving a fabricated guide receipt', async () => {
  const first = fixture('eight_test_1@statecourse.com', { rulesAccepted: true, successes: ['Begin'] });
  assert.equal((await first.call({ action: 'status' })).instructionsRequired, false);
  assert.ok((await first.call({ action: 'launch', step: 'Resuming' })).redirect);
  assert.equal(first.acknowledgments.length, 0);
  const second = fixture('eight_test_2@statecourse.com', { rulesAccepted: true });
  await assert.rejects(second.call({ action: 'launch', step: 'Begin' }), /biosig_instructions_required/);
  await second.call({ action: 'accept', instructionsReadVersion: '2026-11-30' });
  await second.call({ action: 'accept', instructionsReadVersion: '2026-11-30' });
  assert.equal(second.acknowledgments.length, 1);
});

test('a real provider refusal of D5 leaves the demo at Begin and returns the same course error on retry', async () => {
  const f = fixture('eight_test_2@statecourse.com');
  await f.call({ action: 'accept', agreed: true, version: '4', instructionsReadVersion: '2026-11-30' });
  const failed = [];
  f.deps.launch = async () => { throw Error('biosig_course_hours_declined'); };
  f.deps.challenges.fail = async id => failed.push(id);
  for (let attempt = 0; attempt < 2; attempt++) {
    await assert.rejects(f.call({ action: 'launch', step: 'Begin' }), { message: 'biosig_course_configuration_invalid', statusCode: 409 });
  }
  assert.equal(failed.length, 2);
  const status = await f.call({ action: 'status' });
  assert.equal(status.next, 'Begin'); assert.equal(status.steps.filter(step => step.verified).length, 0);
});

test('ordinary and reviewer accounts cannot read, accept or launch demonstration steps', async () => {
  for (const email of ['jesquina@csbs.org', 'mgallagher@csbs.org', 'nmls-open-review@statecourse.com',
    'someone@example.test', 'eight_test_3@statecourse.com', 'eight_test_1+test@statecourse.com']) {
    const f = fixture(email);
    f.deps.enroll = () => assert.fail('a restricted request must not even enroll the student');
    for (const action of ['status', 'accept', 'launch']) {
      await assert.rejects(f.call({ action, agreed: true, version: '4', email: 'eight_test_1@statecourse.com' }),
        { message: 'demo_access_restricted', statusCode: 403 });
    }
  }
  await assert.rejects(studentDemo({ id: 'pending', email: 'eight_test_2@statecourse.com' }, { action: 'status' }),
    { message: 'demo_access_restricted' });
});

test('mortgage entry uses the verified account and an assigned reviewer enrollment before practice', async () => {
  const cannotCall = () => assert.fail('unexpected database operation');
  const user = email => ({ id: 'owner', email, email_confirmed_at: '2026-11-30' });
  for (const email of ['eight_test_1@statecourse.com', 'eight_test_2@statecourse.com']) {
    assert.equal(await mortgageCourseDestination(user(email), { request: cannotCall, enroll: cannotCall }), '/student/nmls-demo/');
  }
  for (const email of ['jesquina@csbs.org', 'mgallagher@csbs.org', 'nmls-open-review@statecourse.com']) {
    const href = await mortgageCourseDestination(user(email), { enroll: cannotCall, request: async path => {
      assert.ok(path.includes('student_id=eq.owner') && path.includes('review_role=in.(student_reviewer,regulator_reviewer)'));
      return [{ id: 'assigned', status: 'active' }];
    } });
    assert.equal(href, '/student/nmls-course/?enrollment_id=assigned');
  }
  assert.equal(await mortgageCourseDestination(user('expired@example.test'), { enroll: cannotCall,
    request: async () => [{ id: 'old', status: 'withdrawn' }] }), '/student/');
  const { enrollment } = fixture('regular@example.test');
  assert.equal(await mortgageCourseDestination({ ...user('regular@example.test'), id: enrollment.student_id }, {
    request: async () => [], enroll: async () => ({ enrollment }) }), '/student/nmls-training/?enrollment_id=enrollment-1');
});
