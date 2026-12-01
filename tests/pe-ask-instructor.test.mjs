import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { peCourseFixture, ids } from './helpers/pe-course-fixture.mjs';
import { executePeQuestion, validatePeQuestionRequest, validatePeQuestionState, PE_QUESTION_LIMIT } from '../netlify/functions/_lib/nmls-pe-question-service.mjs';
import { createPeQuestionHandler } from '../netlify/functions/_lib/nmls-pe-question-http.mjs';
import { createPeLiveHandler } from '../netlify/functions/_lib/nmls-pe-live-http.mjs';
import { installPeAskInstructor } from '../public/statecourse/student/pe-course/ask-instructor.mjs';

// Real SQL in embedded PostgreSQL. The thread is authorized by the same roster, staff
// binding, readiness and course window as the rest of the PE course.
async function fixture(t, { enable = true } = {}) {
  const f = await peCourseFixture();
  t.after(() => f.db.close());
  await f.db.exec(await fs.readFile(new URL('../database/drafts/pe-course-questions.sql', import.meta.url), 'utf8'));
  if (enable) await f.enable();
  const rpc = async (name, args) => {
    assert.equal(name, 'pe_course_question');
    return f.db.transaction(async tx => {
      await tx.exec('set local role service_role');
      return (await tx.query('select pe_course_question($1,$2,$3) result', [args.p_actor_id, args.p_role, args.p_request])).rows[0].result;
    });
  };
  const role = actor => actor === ids.instructor ? 'instructor' : 'student';
  const list = (actor, as = role(actor)) => executePeQuestion({ operation: 'question-list', courseId: ids.course }, actor, as, { rpc });
  const ask = (actor, text, requestId = randomUUID()) => executePeQuestion({ operation: 'question-send', courseId: ids.course, actorId: actor, requestId, text }, actor, 'student', { rpc });
  const answer = (learnerId, text, requestId = randomUUID()) => executePeQuestion({ operation: 'question-send', courseId: ids.course, actorId: ids.instructor, requestId, text, learnerId }, ids.instructor, 'instructor', { rpc });
  return { ...f, rpc, list, ask, answer };
}

test('questions stay closed until the course is enabled', async t => {
  const f = await fixture(t, { enable: false });
  await assert.rejects(() => f.list(ids.a), /pe_course_disabled/);
});

test('a learner sees only their own thread; the instructor sees and answers each thread', async t => {
  const f = await fixture(t);
  assert.deepEqual((await f.list(ids.a)).messages, []);
  const requestId = randomUUID();
  const asked = await f.ask(ids.a, '  Does the three-day rule count Saturdays?  ', requestId);
  assert.deepEqual(asked.messages.map(m => [m.role, m.learnerId, m.text]), [['student', ids.a, 'Does the three-day rule count Saturdays?']]);
  assert.deepEqual((await f.ask(ids.a, 'Does the three-day rule count Saturdays?', requestId)).messages, asked.messages, 'a retried send stores one question');
  await assert.rejects(() => f.ask(ids.a, 'A different question.', requestId), /pe_course_idempotency_conflict/);
  await f.ask(ids.b, 'What is a rate lock?');

  assert.deepEqual((await f.list(ids.b)).messages.map(m => m.text), ['What is a rate lock?'], 'learner B never receives learner A’s question');
  const all = await f.list(ids.instructor);
  assert.deepEqual(all.messages.map(m => m.learnerId), [ids.a, ids.b]);

  await f.answer(ids.a, 'For rescission, yes: Saturday is a business day.');
  const threadA = await f.list(ids.a);
  assert.deepEqual(threadA.messages.map(m => [m.role, m.learnerId]), [['student', ids.a], ['instructor', ids.a]]);
  assert.equal((await f.list(ids.b)).messages.length, 1, 'an answer to A does not appear for B');
  assert.deepEqual([threadA.creditEligible, threadA.certificateEligible, threadA.bankingEligible], [false, false, false]);
});

test('nobody outside the roster, no borrowed role and no borrowed identity gets in', async t => {
  const f = await fixture(t);
  await assert.rejects(() => f.list(ids.forged), /pe_course_access_denied/);
  await assert.rejects(() => f.list(ids.a, 'instructor'), /pe_course_access_denied/);
  await assert.rejects(() => executePeQuestion({ operation: 'question-send', courseId: ids.course, actorId: ids.b, requestId: randomUUID(), text: 'As someone else.' }, ids.a, 'student', { rpc: f.rpc }), /pe_course_access_denied/);
  await assert.rejects(() => f.rpc('pe_course_question', { p_actor_id: ids.a, p_role: 'student', p_request: { operation: 'question-send', courseId: ids.course, requestId: randomUUID(), text: 'Into another thread.', learnerId: ids.b } }), /pe_course_invalid_request/, 'a learner cannot name another learner’s thread');
  await assert.rejects(() => f.answer(ids.forged, 'To someone not on the roster.'), /pe_course_access_denied/);
  await f.db.query("update current_staff_actor_bindings set binding_status='revoked' where auth_user_id=$1", [ids.instructor]);
  await assert.rejects(() => f.list(ids.instructor), /pe_course_access_denied/);
  await f.advance(15 * 24 * 60 * 60000);
  await assert.rejects(() => f.ask(ids.a, 'After the course ended.'), /pe_course_window_closed/);
});

test('questions and answers are an immutable record', async t => {
  const f = await fixture(t);
  await f.ask(ids.a, 'Keep this exactly as asked.');
  await assert.rejects(() => f.db.exec("update pe_course_questions set body='edited'"), /pe_course_immutable/);
  await assert.rejects(() => f.db.exec('delete from pe_course_questions'), /pe_course_immutable/);
  await assert.rejects(() => f.db.query("insert into pe_course_questions(course_id,learner_id,actor_id,role,request_id,body,sent_at) values($1,$2,$3,'student',$4,'x',now())", [ids.course, ids.b, ids.a, randomUUID()]), /check/, 'a learner row cannot sit in another learner’s thread');
});

test('requests are validated before the database and answers are re-checked after it', async () => {
  const listReq = { operation: 'question-list', courseId: ids.course };
  const send = { operation: 'question-send', courseId: ids.course, actorId: ids.a, requestId: randomUUID(), text: 'Hello.' };
  for (const bad of [null, { ...listReq, extra: 1 }, { ...listReq, courseId: 'x' }, { ...send, text: '  ' }, { ...send, text: 'x'.repeat(PE_QUESTION_LIMIT + 1) },
    { ...send, learnerId: ids.b }, { ...send, requestId: 'no' }]) assert.throws(() => validatePeQuestionRequest(bad, 'student'), /pe_course_invalid_request/);
  assert.throws(() => validatePeQuestionRequest(send, 'instructor'), /pe_course_invalid_request/, 'an instructor answer must name the learner');
  assert.equal(validatePeQuestionRequest({ ...send, learnerId: ids.a }, 'instructor').learnerId, ids.a);

  const good = { schemaVersion: 1, courseId: ids.course, actorId: ids.a, role: 'student', serverAt: '2026-10-01T12:00:00Z',
    messages: [{ sequence: 1, learnerId: ids.a, actorId: ids.a, role: 'student', text: 'Q', sentAt: '2026-10-01T11:00:00Z' }],
    creditEligible: false, certificateEligible: false, bankingEligible: false };
  assert.equal(validatePeQuestionState(good, ids.a, ids.course, 'student').messages.length, 1);
  for (const change of [s => { s.messages[0].learnerId = ids.b; s.messages[0].actorId = ids.b; }, s => { s.creditEligible = true; }, s => { s.unexpected = 1; },
    s => { s.messages[0].email = 'a@example.invalid'; }, s => { s.messages[0].sequence = 0; }, s => { s.actorId = ids.b; }, s => { s.messages[0].actorId = ids.b; }]) {
    const state = structuredClone(good); change(state);
    assert.throws(() => validatePeQuestionState(state, ids.a, ids.course, 'student'), /pe_course_unavailable/);
  }
  await assert.rejects(() => executePeQuestion(listReq, ids.a, 'student', { rpc: async () => ({ ...good, messages: [{ ...good.messages[0], learnerId: ids.b, actorId: ids.b }] }) }), /pe_course_unavailable/,
    'a database answer carrying another learner’s question never reaches the browser');
});

test('the HTTP route is default-off and reaches the real SQL; the live room needs its own switch', async t => {
  const f = await fixture(t);
  const request = (path, body) => new Request('https://statecourse.test' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const off = createPeQuestionHandler('student', { authenticate: async () => { throw new Error('must not authenticate while disabled'); }, rpc: f.rpc, sameOrigin: () => {} });
  assert.equal((await off(request('/api/student/pe-question', { operation: 'question-list', courseId: ids.course }))).status, 404);
  const handler = createPeQuestionHandler('student', { authenticate: async () => ({ student: { id: ids.a } }), rpc: f.rpc, enabled: () => true, sameOrigin: () => {} });
  const ok = await handler(request('/api/student/pe-question', { operation: 'question-list', courseId: ids.course }));
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('cache-control'), /no-store/);
  assert.equal((await handler(request('/api/student/pe-question', { operation: 'question-list' }))).status, 400);
  assert.equal((await handler(new Request('https://statecourse.test/api/student/pe-question'))).status, 405);

  const saved = { course: process.env.STATECOURSE_PE_COURSE_ENABLED, live: process.env.STATECOURSE_PE_LIVE_ROOM_ENABLED };
  t.after(() => { for (const [key, name] of [['course', 'STATECOURSE_PE_COURSE_ENABLED'], ['live', 'STATECOURSE_PE_LIVE_ROOM_ENABLED']]) { if (saved[key] === undefined) delete process.env[name]; else process.env[name] = saved[key]; } });
  process.env.STATECOURSE_PE_COURSE_ENABLED = 'true'; delete process.env.STATECOURSE_PE_LIVE_ROOM_ENABLED;
  const live = createPeLiveHandler('student', { authenticate: async () => { throw new Error('must not authenticate while the live room is off'); }, rpc: async () => { throw new Error('unreachable'); }, sameOrigin: () => {} });
  assert.equal((await live(request('/api/student/pe-live', { operation: 'live-poll', courseId: ids.course, after: 0 }))).status, 404, 'the course flag alone does not open the learner-to-learner room');
  const page = await fs.readFile(new URL('../public/statecourse/student/pe-course/index.html', import.meta.url), 'utf8');
  assert.match(page, /id="askInstructor"/);
  assert.doesNotMatch(page, /live-room\.mjs|id="liveRoom"/, 'the course page offers no learner-to-learner channel');
});

test('the page loads on request, sends once with a stable request id, and closes on refusal', { skip: !process.env.PE_JSDOM_MODULE && 'PE_JSDOM_MODULE not set' }, async t => {
  const { JSDOM } = await import(pathToFileURL(process.env.PE_JSDOM_MODULE));
  const dom = new JSDOM('<main><section id="askInstructor"></section></main>', { url: 'http://local/' });
  t.after(() => dom.window.close());
  const w = dom.window, calls = []; let stored = [], fail = null, n = 0;
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body); calls.push({ url, body });
    if (fail) { const f = fail; if (f.once) fail = null; if (f.network) throw new Error('offline'); return { ok: false, status: f.status, json: async () => ({ error: f.error }) }; }
    if (body.operation === 'question-send' && !stored.some(m => m.requestId === body.requestId)) stored.push({ requestId: body.requestId, sequence: stored.length + 1, learnerId: ids.a, actorId: ids.a, role: 'student', text: body.text, sentAt: '2026-10-01T12:00:00Z' });
    return { ok: true, status: 200, json: async () => ({ schemaVersion: 1, courseId: ids.course, actorId: ids.a, role: 'student', serverAt: '2026-10-01T12:00:00Z', messages: stored.map(({ requestId, ...m }) => m) }) };
  };
  const root = w.document.getElementById('askInstructor');
  const panel = installPeAskInstructor({ root, courseId: ids.course, role: 'student', fetchImpl, doc: w.document, newId: () => `30000000-0000-4000-8000-00000000000${++n}` });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const submit = async text => { root.querySelector('textarea').value = text; root.querySelector('textarea').dispatchEvent(new w.Event('input')); root.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true })); await settle(); };
  assert.equal(calls.length, 0, 'nothing is requested until the learner opens the panel');

  w.document.getElementById('askToggle').click(); await settle();
  assert.deepEqual(calls[0], { url: '/api/student/pe-question', body: { operation: 'question-list', courseId: ids.course } });
  assert.match(root.textContent, /No questions yet/);

  fail = { network: true, once: true };
  await submit('  What is a rate lock?  ');
  assert.match(w.document.getElementById('askStatus').textContent, /cannot be duplicated/);
  assert.equal(root.querySelector('textarea').value, '  What is a rate lock?  ', 'the draft survives an interrupted send');
  await submit('  What is a rate lock?  ');
  const sends = calls.filter(c => c.body.operation === 'question-send').map(c => c.body);
  assert.equal(sends.length, 2);
  assert.equal(sends[0].requestId, sends[1].requestId, 'the retry reuses the request id');
  assert.deepEqual(sends[1], { operation: 'question-send', courseId: ids.course, actorId: ids.a, requestId: '30000000-0000-4000-8000-000000000001', text: 'What is a rate lock?' });
  assert.equal(panel.count(), 1);
  assert.equal(root.querySelector('.live-log p').textContent, 'What is a rate lock?');
  assert.equal(root.querySelector('textarea').value, '');

  fail = { status: 403, error: 'pe_course_access_denied' };
  w.document.getElementById('askRefresh').click(); await settle();
  assert.equal(panel.isOpen(), false);
  assert.equal(root.querySelectorAll('.live-log li').length, 0, 'a refused account keeps no questions on screen');
  assert.match(w.document.getElementById('askStatus').textContent, /not available for this account/);
});
