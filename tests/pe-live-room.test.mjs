import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { peCourseFixture, ids } from './helpers/pe-course-fixture.mjs';
import { executePeLive, validatePeLiveRequest, validatePeLiveState, PE_LIVE_MESSAGE_LIMIT } from '../netlify/functions/_lib/nmls-pe-live-service.mjs';
import { createPeLiveHandler } from '../netlify/functions/_lib/nmls-pe-live-http.mjs';
import { installPeLiveRoom, LIVE_POLL_MS } from '../public/statecourse/student/pe-course/live-room.mjs';

// Real SQL in embedded PostgreSQL: the room is authorized by the same roster, staff
// binding, readiness and course window as the teaching workbench.
async function fixture(t, { enable = true } = {}) {
  const f = await peCourseFixture();
  t.after(() => f.db.close());
  await f.db.exec(await fs.readFile(new URL('../database/drafts/pe-course-live-room.sql', import.meta.url), 'utf8'));
  if (enable) await f.enable();
  const rpc = async (name, args) => {
    assert.equal(name, 'pe_course_live');
    return f.db.transaction(async tx => {
      await tx.exec('set local role service_role');
      return (await tx.query('select pe_course_live($1,$2,$3) result', [args.p_actor_id, args.p_role, args.p_request])).rows[0].result;
    });
  };
  const role = actor => actor === ids.instructor ? 'instructor' : 'student';
  const poll = (actor, after = 0, as = role(actor)) => executePeLive({ operation: 'live-poll', courseId: ids.course, after }, actor, as, { rpc });
  const send = (actor, text, { requestId = randomUUID(), after = 0, as = role(actor) } = {}) =>
    executePeLive({ operation: 'live-send', courseId: ids.course, after, actorId: actor, requestId, text }, actor, as, { rpc });
  return { ...f, rpc, poll, send };
}

test('the room stays closed until the course is enabled', async t => {
  const f = await fixture(t, { enable: false });
  await assert.rejects(() => f.poll(ids.a), /pe_course_disabled/);
  await f.db.exec('update pe_course_settings set enabled=true');
  await assert.rejects(() => f.poll(ids.a), /pe_course_access_denied/, 'a roster that is not enabled admits nobody');
});

test('instructor and learners converse in order, with idempotent sends and presence', async t => {
  const f = await fixture(t);
  const empty = await f.poll(ids.a);
  assert.deepEqual(empty.messages, []);
  assert.deepEqual(empty.present, [{ actorId: ids.a, role: 'student' }]);
  assert.equal(empty.instructorPresent, false);
  assert.deepEqual([empty.creditEligible, empty.certificateEligible, empty.bankingEligible], [false, false, false]);

  const requestId = randomUUID();
  const first = await f.send(ids.a, '  Is an escrow shortage the same as a deficiency?  ', { requestId });
  assert.equal(first.messages.length, 1);
  assert.equal(first.messages[0].text, 'Is an escrow shortage the same as a deficiency?');
  assert.equal(first.messages[0].actorId, ids.a);
  const replay = await f.send(ids.a, 'Is an escrow shortage the same as a deficiency?', { requestId });
  assert.deepEqual(replay.messages, first.messages, 'a retried send returns the one committed message');
  await assert.rejects(() => f.send(ids.a, 'A different question entirely.', { requestId }), /pe_course_idempotency_conflict/);
  assert.equal((await f.db.query('select count(*)::int n from pe_course_live_messages')).rows[0].n, 1);

  const seenByB = await f.poll(ids.b);
  assert.deepEqual(seenByB.messages.map(m => m.text), ['Is an escrow shortage the same as a deficiency?']);
  const answer = await f.send(ids.instructor, 'No. A shortage is a projected gap; a deficiency is a negative balance.', { after: seenByB.messages[0].sequence });
  assert.deepEqual(answer.messages.map(m => m.role), ['instructor']);
  const next = await f.poll(ids.a, first.messages[0].sequence);
  assert.deepEqual(next.messages.map(m => [m.role, m.actorId]), [['instructor', ids.instructor]]);
  assert.equal(next.instructorPresent, true);
  assert.deepEqual(next.present.map(p => p.actorId).sort(), [ids.a, ids.b, ids.instructor].sort());

  await f.advance(60000);
  const later = await f.poll(ids.a, next.messages[0].sequence);
  assert.deepEqual(later.messages, []);
  assert.deepEqual(later.present, [{ actorId: ids.a, role: 'student' }], 'people who stopped polling drop out of presence');
  assert.equal(later.instructorPresent, false);
});

test('only this roster and its assigned instructor may enter, and only inside the course window', async t => {
  const f = await fixture(t);
  await assert.rejects(() => f.poll(ids.forged), /pe_course_access_denied/, 'not on the roster');
  await assert.rejects(() => f.poll(ids.a, 0, 'instructor'), /pe_course_access_denied/, 'a learner cannot claim the instructor role');
  await assert.rejects(() => f.poll(ids.instructor, 0, 'student'), /pe_course_access_denied/, 'the instructor is not a learner');
  await assert.rejects(() => executePeLive({ operation: 'live-send', courseId: ids.course, after: 0, actorId: ids.b, requestId: randomUUID(), text: 'Posting as someone else.' }, ids.a, 'student', { rpc: f.rpc }), /pe_course_access_denied/);

  await f.db.query("update current_staff_actor_bindings set binding_status='revoked' where auth_user_id=$1", [ids.instructor]);
  await assert.rejects(() => f.poll(ids.instructor), /pe_course_access_denied/, 'a revoked staff binding closes the room');
  await f.db.query("update current_staff_actor_bindings set binding_status='active' where auth_user_id=$1", [ids.instructor]);
  await f.poll(ids.instructor);

  await f.db.query('update pe_course_roster_members set active=false where course_id=$1 and actor_id=$2', [ids.course, ids.b]);
  await assert.rejects(() => f.poll(ids.b), /pe_course_access_denied/, 'a removed learner loses the room');
  await f.db.query("update students set account_status='suspended' where id=$1", [ids.a]);
  await assert.rejects(() => f.poll(ids.a), /pe_course_access_denied/, 'a suspended account loses the room');
  await f.db.query("update students set account_status='active' where id=$1", [ids.a]);

  await f.advance(15 * 24 * 60 * 60000);
  await assert.rejects(() => f.poll(ids.a), /pe_course_window_closed/);
  await assert.rejects(() => f.send(ids.instructor, 'After the course has ended.'), /pe_course_window_closed/);
});

test('a learner who has not finished course entry cannot join', async t => {
  const f = await fixture(t);
  const course = '10000000-0000-4000-8000-000000000077', hash = 'a'.repeat(64), rendered = 'b'.repeat(64);
  await f.db.query("insert into pe_course_rocs_documents values('4',$1,$2,'Exact synthetic ROCS text for isolated acceptance only.','official://synthetic-test','2026-10-01T11:00Z',null)", [hash, rendered]);
  await f.db.query(`insert into pe_course_rosters(id,title,content_hash,timezone,opens_at,closes_at,assigned_instructor_id,enabled,offering_mode,rocs_version,rocs_document_hash,rocs_rendered_hash)
    select $1,'Prerequisite-bound roster',content_hash,timezone,opens_at,closes_at,assigned_instructor_id,true,'prerequisite_bound','4',$2,$3 from pe_course_rosters where id=$4`, [course, hash, rendered, ids.course]);
  await f.db.query("insert into pe_course_roster_members values($1,$2,'student',true)", [course, ids.a]);
  await f.db.query("insert into pe_course_identity_evidence(course_id,actor_id,status) values($1,$2,'pending')", [course, ids.a]);
  await assert.rejects(() => executePeLive({ operation: 'live-poll', courseId: course, after: 0 }, ids.a, 'student', { rpc: f.rpc }), /pe_course_readiness_required/);
  assert.equal((await f.db.query('select count(*)::int n from pe_course_live_presence where course_id=$1', [course])).rows[0].n, 0, 'a refused learner leaves no presence');
});

test('messages are an immutable record', async t => {
  const f = await fixture(t);
  await f.send(ids.a, 'A message that must stay exactly as sent.');
  await assert.rejects(() => f.db.exec("update pe_course_live_messages set body='edited'"), /pe_course_immutable/);
  await assert.rejects(() => f.db.exec('delete from pe_course_live_messages'), /pe_course_immutable/);
});

test('requests are validated before the database and answers are re-checked after it', async t => {
  const base = { operation: 'live-poll', courseId: ids.course, after: 0 };
  const sendBase = { operation: 'live-send', courseId: ids.course, after: 0, actorId: ids.a, requestId: randomUUID(), text: 'Hello.' };
  for (const bad of [null, [], { ...base, extra: 1 }, { ...base, after: -1 }, { ...base, after: 1.5 }, { ...base, after: '0' }, { ...base, courseId: 'x' },
    { ...base, operation: 'snapshot' }, { ...sendBase, text: '   ' }, { ...sendBase, text: 'x'.repeat(PE_LIVE_MESSAGE_LIMIT + 1) }, { ...sendBase, requestId: 'nope' },
    { operation: 'live-send', courseId: ids.course, after: 0, text: 'No actor or request id.' }])
    assert.throws(() => validatePeLiveRequest(bad, 'student'), /pe_course_invalid_request/);
  assert.throws(() => validatePeLiveRequest(base, 'owner'), /pe_course_invalid_request/);
  assert.equal(validatePeLiveRequest({ ...sendBase, text: '  Hello.  ' }, 'student').text, 'Hello.');

  const good = { schemaVersion: 1, courseId: ids.course, actorId: ids.a, role: 'student', serverAt: '2026-10-01T12:00:00Z',
    messages: [{ sequence: 3, actorId: ids.b, role: 'student', text: 'Hi', sentAt: '2026-10-01T11:59:00Z' }],
    present: [{ actorId: ids.a, role: 'student' }], creditEligible: false, certificateEligible: false, bankingEligible: false };
  assert.equal(validatePeLiveState(good, ids.a, ids.course, 'student', 0).messages.length, 1);
  for (const change of [s => { s.creditEligible = true; }, s => { s.unexpected = 'private'; }, s => { s.actorId = ids.b; }, s => { s.courseId = ids.other; },
    s => { s.messages[0].sequence = 0; }, s => { s.messages[0].email = 'a@example.invalid'; }, s => { s.messages[0].sentAt = '2026-10-01T13:00:00Z'; },
    s => { s.present = []; }, s => { s.present.push({ actorId: ids.a, role: 'student' }); }, s => { s.messages[0].text = ''; }]) {
    const state = structuredClone(good); change(state);
    assert.throws(() => validatePeLiveState(state, ids.a, ids.course, 'student', 0), /pe_course_unavailable/);
  }
  await assert.rejects(() => executePeLive(base, ids.a, 'student', { rpc: async () => ({ ...good, unexpected: 'private' }) }), /pe_course_unavailable/);
  await assert.rejects(() => executePeLive(base, 'not-a-uuid', 'student', { rpc: async () => good }), /pe_course_access_denied/);
});

test('the HTTP route is default-off, POST-only, JSON-only and reaches the real SQL', async t => {
  const f = await fixture(t);
  const request = (body, init = {}) => new Request('https://statecourse.test/api/student/pe-live', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://statecourse.test' }, body: JSON.stringify(body), ...init });
  const handler = createPeLiveHandler('student', { authenticate: async () => ({ student: { id: ids.a } }), rpc: f.rpc, enabled: () => true, sameOrigin: () => {} });
  const off = createPeLiveHandler('student', { authenticate: async () => { throw new Error('must not authenticate while disabled'); }, rpc: f.rpc, sameOrigin: () => {} });
  assert.equal((await off(request({ operation: 'live-poll', courseId: ids.course, after: 0 }))).status, 404);
  assert.equal((await handler(new Request('https://statecourse.test/api/student/pe-live'))).status, 405);
  assert.equal((await handler(request({}, { headers: { 'content-type': 'text/plain' } }))).status, 415);
  assert.equal((await handler(request({ operation: 'live-poll', courseId: ids.course }))).status, 400);
  const ok = await handler(request({ operation: 'live-poll', courseId: ids.course, after: 0 }));
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('cache-control'), /no-store/);
  assert.match(ok.headers.get('x-robots-tag'), /noindex/);
  assert.equal((await ok.json()).actorId, ids.a);
  const stranger = createPeLiveHandler('student', { authenticate: async () => ({ student: { id: ids.forged } }), rpc: f.rpc, enabled: () => true, sameOrigin: () => {} });
  const denied = await stranger(request({ operation: 'live-poll', courseId: ids.course, after: 0 }));
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), { error: 'pe_course_access_denied' });
  const signedOut = createPeLiveHandler('student', { authenticate: async () => { throw new Error('student_auth_required'); }, rpc: f.rpc, enabled: () => true, sameOrigin: () => {} });
  assert.equal((await signedOut(request({ operation: 'live-poll', courseId: ids.course, after: 0 }))).status, 401);
});

test('the page opens the room on request, sends once with a stable request id, and closes on refusal', { skip: !process.env.PE_JSDOM_MODULE && 'PE_JSDOM_MODULE not set' }, async t => {
  const { JSDOM } = await import(pathToFileURL(process.env.PE_JSDOM_MODULE));
  const dom = new JSDOM('<main><section id="liveRoom"></section></main>', { url: 'http://local/', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const w = dom.window, timers = [];
  const win = { navigator: { onLine: true }, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: () => {} };
  const calls = []; let sequence = 0, refuse = null;
  const state = messages => ({ schemaVersion: 1, courseId: ids.course, actorId: ids.a, role: 'student', serverAt: '2026-10-01T12:00:00Z', messages,
    present: [{ actorId: ids.a, role: 'student' }, { actorId: ids.instructor, role: 'instructor' }], instructorPresent: true });
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body); calls.push({ url, body });
    if (refuse) return { ok: false, status: refuse.status, json: async () => ({ error: refuse.error }) };
    const messages = body.operation === 'live-send' ? [{ sequence: ++sequence, actorId: ids.a, role: 'student', text: body.text, sentAt: '2026-10-01T12:00:00Z' }] : [];
    return { ok: true, status: 200, json: async () => state(messages) };
  };
  const root = w.document.getElementById('liveRoom');
  const room = installPeLiveRoom({ root, courseId: ids.course, role: 'student', fetchImpl, doc: w.document, win, newId: () => '30000000-0000-4000-8000-000000000001' });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const $ = id => w.document.getElementById(id);
  assert.equal(calls.length, 0, 'nothing is requested until the person opens the room');
  assert.equal($('livePanel').hidden, true);

  $('liveToggle').click(); await settle();
  assert.equal(room.isOpen(), true);
  assert.deepEqual(calls[0], { url: '/api/student/pe-live', body: { operation: 'live-poll', courseId: ids.course, after: 0 } });
  assert.match($('livePresence').textContent, /Your instructor is in the room\. Learners here now: 1\./);
  assert.equal(timers.at(-1).ms, LIVE_POLL_MS);

  $('liveText').value = '  What changes at consummation?  ';
  $('liveForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await settle();
  const sent = calls.at(-1).body;
  assert.deepEqual(sent, { operation: 'live-send', courseId: ids.course, after: 0, actorId: ids.a, requestId: '30000000-0000-4000-8000-000000000001', text: 'What changes at consummation?' });
  assert.equal($('liveLog').children.length, 1);
  assert.equal($('liveLog').querySelector('strong').textContent, 'You');
  assert.equal($('liveLog').querySelector('p').textContent, 'What changes at consummation?');
  assert.equal($('liveText').value, '');
  assert.equal(room.lastSequence(), 1);

  await timers.at(-1).fn(); await settle();
  assert.deepEqual(calls.at(-1).body, { operation: 'live-poll', courseId: ids.course, after: 1 }, 'later polls ask only for newer messages');

  refuse = { status: 403, error: 'pe_course_access_denied' };
  await timers.at(-1).fn(); await settle();
  assert.equal(room.isOpen(), false);
  assert.equal($('liveLog').children.length, 0, 'a refused account keeps no conversation on screen');
  assert.equal($('liveToggle').hidden, true);
  assert.match($('liveStatus').textContent, /not available for this account/);
  const before = calls.length; $('liveToggle').click(); await settle();
  assert.equal(calls.length, before, 'a closed room does not reconnect by itself');
});
