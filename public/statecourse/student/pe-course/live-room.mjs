// Live room: real-time text conversation between the assigned instructor and the learners
// of one course. It is separate from the teaching workbench on purpose. Nothing typed here
// is teaching evidence, observed time or credit; the threaded exchange in each unit is.
//
// The room is opened by the person, polls only while it is open and the page is visible
// and online, and closes itself the moment the server says the account may not be here.
export const LIVE_POLL_MS = 3000;
export const LIVE_TEXT_LIMIT = 2000;

export function installPeLiveRoom({ root, courseId, role, fetchImpl = (...args) => fetch(...args), doc = document, win = window, now = () => Date.now(), newId = () => crypto.randomUUID() }) {
  const endpoint = role === 'instructor' ? '/api/admin/pe-live' : '/api/student/pe-live';
  const el = (tag, props = {}, ...children) => { const node = doc.createElement(tag); Object.assign(node, props); node.append(...children); return node; };
  const title = el('h2', { id: 'liveRoomTitle', textContent: 'Live room' });
  const intro = el('p', { className: 'hint', textContent: role === 'instructor'
    ? 'Talk with the learners who are in the course right now. Teaching feedback still belongs in each unit, where it is kept with the learner’s work.'
    : 'Talk with your instructor and classmates in real time while you are in the course. Graded work still belongs in each unit. Use fictional course materials only; do not enter real borrower information.' });
  const toggle = el('button', { type: 'button', id: 'liveToggle', textContent: 'Open live room' });
  const status = el('p', { id: 'liveStatus', role: 'status' });
  const presence = el('p', { id: 'livePresence' });
  const log = el('ol', { id: 'liveLog', className: 'live-log', tabIndex: 0 });
  log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', 'Live room messages');
  const label = el('label', { htmlFor: 'liveText', textContent: `Your message (up to ${LIVE_TEXT_LIMIT.toLocaleString('en-US')} characters)` });
  const text = el('textarea', { id: 'liveText', rows: 3, maxLength: LIVE_TEXT_LIMIT });
  const send = el('button', { type: 'submit', id: 'liveSend', textContent: 'Send' });
  const form = el('form', { id: 'liveForm' }, label, text, send);
  const panel = el('div', { id: 'livePanel', hidden: true }, presence, log, form);
  root.setAttribute('aria-labelledby', 'liveRoomTitle');
  root.replaceChildren(title, intro, toggle, status, panel);

  let open = false, busy = false, after = 0, pending = null, timer = null, self = null, closedByServer = false;
  const say = message => { status.textContent = message; };
  const visible = () => doc.visibilityState === 'visible' && win.navigator.onLine !== false;
  const name = message => message.role === 'instructor' ? 'Instructor' : message.actorId === self ? 'You' : `Learner ${message.actorId.slice(-6)}`;
  const clock = iso => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  function shut(message) {
    open = false; closedByServer = true; after = 0; pending = null; self = null;
    if (timer) { win.clearTimeout(timer); timer = null; }
    log.replaceChildren(); presence.textContent = ''; text.value = ''; panel.hidden = true; toggle.hidden = true; say(message);
  }
  function accept(state) {
    self = state.actorId;
    for (const message of state.messages) {
      if (message.sequence <= after) continue;
      after = message.sequence;
      const item = el('li', { className: message.role === 'instructor' ? 'live-instructor' : message.actorId === self ? 'live-own' : '' },
        el('strong', { textContent: name(message) }), el('time', { dateTime: message.sentAt, textContent: clock(message.sentAt) }), el('p', { textContent: message.text }));
      log.append(item);
    }
    if (state.messages.length) log.scrollTop = log.scrollHeight;
    const learners = state.present.filter(person => person.role === 'student').length;
    presence.textContent = `${state.instructorPresent ? 'Your instructor is in the room.' : 'Your instructor is not in the room right now.'} Learners here now: ${learners}.`;
    if (role === 'instructor') presence.textContent = `Learners here now: ${learners}.`;
  }
  async function call(input) {
    const response = await fetchImpl(endpoint, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
    let body = null; try { body = await response.json(); } catch { body = null; }
    if (!response.ok) { const error = new Error(body?.error || 'pe_course_unavailable'); error.status = response.status; throw error; }
    return body;
  }
  const refusal = error => error.message === 'pe_course_readiness_required' ? 'Finish the course entry steps (Rules of Conduct and identification) before joining the live room.'
    : error.message === 'pe_course_window_closed' ? 'The live room is open only during the scheduled course dates.'
    : error.status === 401 ? 'Sign in with your assigned account to use the live room.' : 'The live room is not available for this account.';
  function schedule() { if (timer) win.clearTimeout(timer); timer = open ? win.setTimeout(tick, LIVE_POLL_MS) : null; }
  async function tick() {
    timer = null;
    if (!open) return;
    if (busy || !visible()) { schedule(); return; }
    busy = true;
    try {
      if (pending) { accept(await call(pending)); pending = null; text.value = ''; say(''); }
      else accept(await call({ operation: 'live-poll', courseId, after }));
    } catch (error) {
      if ([401, 403, 404].includes(error.status) || ['pe_course_readiness_required', 'pe_course_window_closed'].includes(error.message)) { busy = false; shut(refusal(error)); return; }
      if (pending && error.status && error.status < 500) { pending = null; say('That message was not accepted. Check its length and try again.'); }
      else say(pending ? 'Connection interrupted. Your message will be sent again automatically; it cannot be duplicated.' : 'Connection interrupted. Reconnecting…');
    } finally { busy = false; send.disabled = !!pending; }
    schedule();
  }
  toggle.onclick = () => {
    if (closedByServer) return;
    open = !open; panel.hidden = !open; toggle.textContent = open ? 'Leave live room' : 'Open live room';
    if (open) { say('Connecting…'); tick().then(() => { if (open && !status.textContent.startsWith('Connection')) say(''); }); text.focus?.(); }
    else { if (timer) { win.clearTimeout(timer); timer = null; } say('You left the live room. Messages are kept for the course record.'); }
  };
  form.onsubmit = event => {
    event.preventDefault();
    const value = text.value.trim();
    if (!open || pending || !self || !value || value.length > LIVE_TEXT_LIMIT) return;
    pending = { operation: 'live-send', courseId, after, actorId: self, requestId: newId(), text: value };
    send.disabled = true;
    if (timer) { win.clearTimeout(timer); timer = null; }
    tick();
  };
  doc.addEventListener('visibilitychange', () => { if (open && visible() && !timer && !busy) tick(); });
  return { isOpen: () => open, lastSequence: () => after, startedAt: now() };
}

if (typeof document !== 'undefined' && document.getElementById('liveRoom')) {
  const query = new URLSearchParams(location.search), courseId = query.get('course');
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courseId || ''))
    installPeLiveRoom({ root: document.getElementById('liveRoom'), courseId, role: query.get('role') === 'instructor' ? 'instructor' : 'student' });
}
