// "Ask your instructor": a private written thread between one learner and the course
// instructor. A learner sees only their own questions and the instructor's answers.
// The instructor sees every learner's thread and answers each one separately.
// Nothing typed here is graded work, observed time or credit.
export const ASK_TEXT_LIMIT = 4000;

export function installPeAskInstructor({ root, courseId, role, fetchImpl = (...args) => fetch(...args), doc = document, newId = () => crypto.randomUUID() }) {
  const endpoint = role === 'instructor' ? '/api/admin/pe-question' : '/api/student/pe-question';
  const el = (tag, props = {}, ...children) => { const node = doc.createElement(tag); Object.assign(node, props); node.append(...children); return node; };
  const title = el('h2', { id: 'askTitle', textContent: role === 'instructor' ? 'Learner questions' : 'Ask your instructor' });
  const intro = el('p', { className: 'hint', textContent: role === 'instructor'
    ? 'Each learner’s questions are private to that learner. Answer in the learner’s own thread.'
    : 'Send a question about the course material to your instructor. Only you and your instructor can see it. Use fictional course materials only; do not enter real borrower information.' });
  const toggle = el('button', { type: 'button', id: 'askToggle', textContent: role === 'instructor' ? 'Open learner questions' : 'Open my questions' });
  const refresh = el('button', { type: 'button', id: 'askRefresh', className: 'secondary', textContent: role === 'instructor' ? 'Check for new questions' : 'Check for answers', hidden: true });
  const status = el('p', { id: 'askStatus', role: 'status' });
  const threads = el('div', { id: 'askThreads', hidden: true });
  root.setAttribute('aria-labelledby', 'askTitle');
  root.replaceChildren(title, intro, el('div', { className: 'toolbar' }, toggle, refresh), status, threads);

  let open = false, busy = false, self = null, closedByServer = false, messages = [];
  const drafts = new Map(), pending = new Map();
  const say = message => { status.textContent = message; };
  const clock = iso => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  function shut(message) {
    open = false; closedByServer = true; self = null; messages = []; drafts.clear(); pending.clear();
    threads.replaceChildren(); threads.hidden = true; toggle.hidden = true; refresh.hidden = true; say(message);
  }
  function form(learnerId) {
    const id = `askText-${learnerId.slice(-6)}`;
    const text = el('textarea', { id, rows: 3, maxLength: ASK_TEXT_LIMIT, value: drafts.get(learnerId) || '' });
    text.oninput = () => drafts.set(learnerId, text.value);
    const send = el('button', { type: 'submit', textContent: role === 'instructor' ? 'Send answer' : 'Send question', disabled: busy });
    const node = el('form', { className: 'ask-form' }, el('label', { htmlFor: id, textContent: role === 'instructor' ? 'Your answer' : `Your question (up to ${ASK_TEXT_LIMIT.toLocaleString('en-US')} characters)` }), text, send);
    node.dataset.learner = learnerId;
    node.onsubmit = event => { event.preventDefault(); submit(learnerId, text.value); };
    return node;
  }
  function thread(learnerId, items) {
    const list = el('ol', { className: 'live-log' });
    for (const message of items) list.append(el('li', { className: message.role === 'instructor' ? 'live-instructor' : '' },
      el('strong', { textContent: message.role === 'instructor' ? 'Instructor' : role === 'instructor' ? `Learner ${message.learnerId.slice(-6)}` : 'You' }),
      el('time', { dateTime: message.sentAt, textContent: clock(message.sentAt) }), el('p', { textContent: message.text })));
    const section = el('section', { className: 'ask-thread' });
    section.dataset.learner = learnerId;
    if (role === 'instructor') section.append(el('h3', { textContent: `Learner ${learnerId.slice(-6)}` }));
    if (!items.length) section.append(el('p', { className: 'hint', textContent: 'No questions yet.' })); else section.append(list);
    section.append(form(learnerId));
    return section;
  }
  function render() {
    if (!open || !self) return;
    if (role === 'student') { threads.replaceChildren(thread(self, messages)); return; }
    const byLearner = new Map();
    for (const message of messages) { if (!byLearner.has(message.learnerId)) byLearner.set(message.learnerId, []); byLearner.get(message.learnerId).push(message); }
    threads.replaceChildren(...(byLearner.size ? [...byLearner].map(([learnerId, items]) => thread(learnerId, items))
      : [el('p', { className: 'hint', textContent: 'No learner has asked a question yet.' })]));
  }
  async function call(input) {
    const response = await fetchImpl(endpoint, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
    let body = null; try { body = await response.json(); } catch { body = null; }
    if (!response.ok) { const error = new Error(body?.error || 'pe_course_unavailable'); error.status = response.status; throw error; }
    return body;
  }
  const refusal = error => error.message === 'pe_course_readiness_required' ? 'Finish the course entry steps (Rules of Conduct and identification) before sending a question.'
    : error.message === 'pe_course_window_closed' ? 'Questions can be sent only during the scheduled course dates.'
    : error.status === 401 ? 'Sign in with your assigned account to ask a question.' : 'Questions are not available for this account.';
  const fatal = error => [401, 403, 404].includes(error.status) || ['pe_course_readiness_required', 'pe_course_window_closed'].includes(error.message);
  async function run(input, done) {
    if (busy || closedByServer) return;
    busy = true; render();
    try { const state = await call(input); self = state.actorId; messages = state.messages; done?.(); say(''); }
    catch (error) {
      if (fatal(error)) { busy = false; shut(refusal(error)); return; }
      say(input.operation === 'question-send'
        ? (error.status && error.status < 500 ? 'That message was not accepted. Check its length and try again.' : 'Connection interrupted. Press send again; your message cannot be duplicated.')
        : 'Connection interrupted. Try again.');
      if (input.operation === 'question-send' && error.status && error.status < 500) pending.delete(input.learnerId || self);
    } finally { busy = false; render(); }
  }
  function submit(learnerId, raw) {
    const text = raw.trim();
    if (!open || !self || !text || text.length > ASK_TEXT_LIMIT) return;
    // A retry of the same text reuses its request id, so an interrupted send is never stored twice.
    const prior = pending.get(learnerId), requestId = prior?.text === text ? prior.requestId : newId();
    pending.set(learnerId, { text, requestId });
    run({ operation: 'question-send', courseId, actorId: self, requestId, text, ...(role === 'instructor' ? { learnerId } : {}) },
      () => { pending.delete(learnerId); drafts.delete(learnerId); });
  }
  toggle.onclick = () => {
    if (closedByServer) return;
    open = !open; threads.hidden = !open; refresh.hidden = !open;
    toggle.textContent = open ? 'Close' : role === 'instructor' ? 'Open learner questions' : 'Open my questions';
    if (open) { say('Loading…'); run({ operation: 'question-list', courseId }); } else say('');
  };
  refresh.onclick = () => { if (open) run({ operation: 'question-list', courseId }); };
  return { isOpen: () => open, count: () => messages.length };
}

if (typeof document !== 'undefined' && document.getElementById('askInstructor')) {
  const query = new URLSearchParams(location.search), courseId = query.get('course');
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courseId || ''))
    installPeAskInstructor({ root: document.getElementById('askInstructor'), courseId, role: query.get('role') === 'instructor' ? 'instructor' : 'student' });
}
