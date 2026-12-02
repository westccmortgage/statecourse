// Instructor notices on the PE course page: new learner questions, written assignments and
// final cases on the assigned roster. Shown only with role=instructor. A notice names what
// happened and where; the work itself is read in the unit or in "Learner questions".
const LABEL = { question: 'New question', assignment: 'Written assignment handed in', final_case: 'Final case recorded' };

export function installPeNotices({ root, courseId, fetchImpl = (...args) => fetch(...args), doc = document }) {
  const el = (tag, props = {}, ...children) => { const node = doc.createElement(tag); Object.assign(node, props); node.append(...children); return node; };
  const status = el('p', { id: 'noticeStatus', role: 'status' });
  const list = el('ul', { id: 'noticeList' });
  const check = el('button', { type: 'button', id: 'noticeRefresh', className: 'secondary', textContent: 'Check for new work' });
  const seen = el('button', { type: 'button', id: 'noticeSeen', textContent: 'Mark all as read', hidden: true });
  root.replaceChildren(el('h2', { id: 'noticeTitle', textContent: 'New for you' }), el('div', { className: 'toolbar' }, check, seen), status, list);
  root.setAttribute('aria-labelledby', 'noticeTitle');
  let state = null, busy = false;

  async function send(body) {
    const r = await fetchImpl('/api/admin/pe-question', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const out = await r.json();
    if (!r.ok) { const e = new Error(out.error || 'unavailable'); e.status = r.status; throw e; }
    if (out.courseId !== courseId) throw new Error('unavailable');
    return out;
  }
  function render() {
    check.disabled = busy; seen.hidden = !state || state.unread === 0; seen.disabled = busy;
    if (!state) { list.replaceChildren(); return; }
    status.textContent = state.unread ? `${state.unread} new since you last marked them read.` : 'Nothing new.';
    list.replaceChildren(...[...state.notices].reverse().map(n => {
      const li = el('li', { className: n.unread ? 'notice unread' : 'notice', textContent: `${n.unread ? 'New · ' : ''}${LABEL[n.kind]}${n.unitId ? ` in unit ${n.unitId}` : ''} · learner ${n.learnerId.slice(-6)} · ${new Date(n.createdAt).toISOString().slice(0, 16).replace('T', ' ')} UTC` });
      li.dataset.kind = n.kind; return li;
    }));
  }
  async function run(body) {
    if (busy) return; busy = true; render();
    try { state = await send(body); }
    catch (error) { state = null; status.textContent = [401, 403, 404].includes(error.status) ? 'Notices are not available for this account.' : `Notices unavailable: ${error.message}.`; }
    finally { busy = false; render(); }
  }
  check.onclick = () => run({ operation: 'notice-list', courseId });
  seen.onclick = () => { const last = state?.notices.at(-1)?.sequence; if (last) run({ operation: 'notice-seen', courseId, seenThrough: last }); };
  return { refresh: () => run({ operation: 'notice-list', courseId }), get state() { return state; } };
}

if (typeof document !== 'undefined' && document.getElementById('instructorNotices')) {
  const query = new URLSearchParams(location.search), courseId = query.get('course');
  const root = document.getElementById('instructorNotices');
  if (query.get('role') === 'instructor' && /^[0-9a-f-]{36}$/i.test(courseId || '')) { root.hidden = false; installPeNotices({ root, courseId }).refresh(); }
}
