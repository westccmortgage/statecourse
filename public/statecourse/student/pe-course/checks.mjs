// Section checks and module quizzes on the PE course page (reading-first model).
// The server grades every answer; this page never sees an answer key before the learner has
// answered. A unit's reading is split into as many parts as the unit has section checks, and
// each check follows its part. The module quiz opens once every unit of the module is complete.
// A learner sees only their own answers. The instructor sees the roster's results.

// Where a unit's k checks sit among its reading sections: check i follows part i of k.
export function checkAnchors(chunks, unitId, count) {
  const own = chunks.map((chunk, index) => ({ chunk, index })).filter(x => x.chunk.unit === unitId);
  if (!count) return [];
  if (!own.length) return Array.from({ length: count }, () => null);
  return Array.from({ length: count }, (_, i) => own[Math.min(own.length - 1, Math.ceil((i + 1) * own.length / count) - 1)].index);
}

export function installPeChecks({ root, role, courseId, api, doc = document, newId = () => crypto.randomUUID(), onChange = () => {} }) {
  const el = (tag, props = {}, ...children) => { const node = doc.createElement(tag); Object.assign(node, props); node.append(...children); return node; };
  let state = null, busy = false, view = { unitId: null, module: null, chunks: [], index: 0, moduleComplete: false };
  const pending = new Map(), choices = new Map(), quizChoices = new Map();
  const outcomes = new Map();
  let quizOutcome = null, message = '';

  const sectionsFor = unitId => (state?.sections || []).filter(s => s.unit === unitId).sort((a, b) => a.position - b.position);
  const moduleFor = module => (state?.modules || []).find(m => m.module === module) || null;
  const unitChecksPassed = unitId => { const s = sectionsFor(unitId); return s.length > 0 && s.every(x => x.passed); };

  async function send(input) {
    busy = true; render();
    try {
      const out = await api(input);
      state = out; pending.delete(input.operation === 'check-answer' ? input.itemId : input.moduleId);
      message = '';
      return out;
    } catch (error) {
      if (error.status && error.status < 500) pending.delete(input.operation === 'check-answer' ? input.itemId : input.moduleId);
      message = error.status && error.status < 500 ? `Not saved: ${error.message}.` : 'Connection interrupted. Use "Try again"; the saved request will not be counted twice.';
      throw error;
    } finally { busy = false; render(); onChange(); }
  }
  async function refresh() {
    try { state = await api({ operation: 'checks-snapshot', courseId }); message = ''; }
    catch (error) { message = `Checks unavailable: ${error.message}`; }
    render(); onChange(); return state;
  }
  async function answer(item) {
    const choice = choices.get(item.id);
    if (!choice || busy) return;
    const input = pending.get(item.id) || { operation: 'check-answer', courseId, actorId: state.actorId, requestId: newId(), unitId: item.unit, itemId: item.id, choice };
    pending.set(item.id, input);
    try { const out = await send(input); outcomes.set(item.id, out.outcome); } catch {}
    render();
  }
  async function submitQuiz(module) {
    const quiz = moduleFor(module);
    if (!quiz || busy || quiz.questions.some(q => !quizChoices.get(q.id))) return;
    const input = pending.get(module) || { operation: 'quiz-submit', courseId, actorId: state.actorId, requestId: newId(), moduleId: module,
      answers: Object.fromEntries(quiz.questions.map(q => [q.id, quizChoices.get(q.id)])) };
    pending.set(module, input);
    try { const out = await send(input); quizOutcome = out.outcome; if (out.outcome.passed) for (const q of quiz.questions) quizChoices.delete(q.id); } catch {}
    render();
  }

  function question(item, { name, selected, onPick, disabled }) {
    const fieldset = el('fieldset', { className: 'check-question' }, el('legend', { textContent: item.prompt }));
    for (const choice of item.choices) {
      const id = `${name}-${choice.id}`;
      const input = el('input', { type: 'radio', name, id, value: choice.id, checked: selected === choice.id, disabled });
      input.onchange = () => onPick(choice.id);
      fieldset.append(el('div', { className: 'check-choice' }, input, el('label', { htmlFor: id, textContent: `${choice.id}. ${choice.text}` })));
    }
    return fieldset;
  }
  function sources(list) {
    return el('ul', { className: 'check-sources' }, ...(list || []).map(s => { const a = el('a', { href: s.url, textContent: s.reference, target: '_blank', rel: 'noopener' }); return el('li', {}, a); }));
  }

  function renderSections() {
    const items = sectionsFor(view.unitId);
    if (!items.length) return el('p', { className: 'hint', textContent: 'No section checks are loaded for this unit.' });
    const anchors = checkAnchors(view.chunks, view.unitId, items.length);
    const list = el('ol', { className: 'check-list' });
    items.forEach((item, i) => {
      const anchor = anchors[i];
      const where = anchor === null || anchor === undefined ? 'this unit’s reading' : `reading section ${anchor + 1}${view.chunks[anchor] ? ` (${view.chunks[anchor].title})` : ''}`;
      const reached = anchor === null || anchor === undefined || view.index >= anchor || item.passed;
      const li = el('li', { className: 'check-item' });
      li.dataset.item = item.id;
      li.append(el('h4', { textContent: `Check ${i + 1} of ${items.length} · after ${where}` }));
      if (item.passed) {
        li.append(el('p', { className: 'check-passed', textContent: 'Answered correctly.' }), el('p', { textContent: item.rationale }), sources(item.sources));
      } else if (role === 'instructor') {
        li.append(el('p', { className: 'hint', textContent: item.prompt }));
      } else if (!reached) {
        li.append(el('p', { className: 'hint', textContent: 'Read up to this section first. The check appears here when you reach it.' }));
      } else {
        const name = `check-${item.id}`;
        li.append(question(item, { name, selected: choices.get(item.id), disabled: busy, onPick: value => { choices.set(item.id, value); render(); } }));
        const outcome = outcomes.get(item.id);
        if (outcome && !outcome.correct) li.append(el('p', { className: 'check-feedback', role: 'status', textContent: outcome.feedback }));
        const button = el('button', { type: 'button', textContent: pending.has(item.id) ? 'Try again' : 'Check my answer', disabled: busy || !choices.get(item.id) });
        button.dataset.action = 'check';
        button.onclick = () => answer(item);
        li.append(button);
      }
      list.append(li);
    });
    return list;
  }

  function renderQuiz() {
    const quiz = moduleFor(view.module);
    const box = el('div', { className: 'module-quiz' });
    if (!quiz) return box;
    box.append(el('h4', { textContent: `${view.module} module quiz · ${quiz.total} questions · ${quiz.requiredCorrect} correct to pass` }));
    if (role === 'instructor') { box.append(el('p', { className: 'hint', textContent: 'Learner results appear in the course record export.' })); return box; }
    if (quiz.passed) {
      box.append(el('p', { className: 'check-passed', textContent: `Passed (${quiz.attempts} attempt${quiz.attempts === 1 ? '' : 's'}).` }));
      if (quizOutcome?.moduleId === view.module && quizOutcome.rationales)
        box.append(el('ol', {}, ...quiz.questions.map(q => el('li', {}, el('p', { textContent: q.prompt }), el('p', { className: 'hint', textContent: quizOutcome.rationales[q.id] })))));
      return box;
    }
    if (!view.moduleComplete) { box.append(el('p', { className: 'hint', textContent: 'The quiz opens once every unit of this module is complete.' })); return box; }
    if (quizOutcome?.moduleId === view.module && !quizOutcome.passed)
      box.append(el('p', { className: 'check-feedback', role: 'status', textContent: `${quizOutcome.correct} of ${quizOutcome.total} correct; ${quizOutcome.requiredCorrect} needed. Review the module reading, then try again. Individual results are shown once you pass.` }));
    const form = el('form', { className: 'quiz-form' });
    quiz.questions.forEach((q, i) => form.append(question({ ...q, prompt: `${i + 1}. ${q.prompt}` }, { name: `quiz-${q.id}`, selected: quizChoices.get(q.id), disabled: busy, onPick: value => { quizChoices.set(q.id, value); render(); } })));
    const submit = el('button', { type: 'submit', textContent: pending.has(view.module) ? 'Try again' : 'Submit quiz', disabled: busy || quiz.questions.some(q => !quizChoices.get(q.id)) });
    submit.dataset.action = 'quiz';
    form.append(submit);
    form.onsubmit = event => { event.preventDefault(); submitQuiz(view.module); };
    box.append(form);
    return box;
  }

  function render() {
    if (!state || !view.unitId) { root.replaceChildren(); return; }
    root.replaceChildren(
      el('h3', { textContent: 'Section checks' }),
      el('p', { className: 'hint', textContent: 'Each check follows a part of this unit’s reading and is marked automatically. Answer every check correctly to complete the unit. Checks carry no credit by themselves.' }),
      el('p', { className: 'check-status', role: 'status', textContent: message }),
      renderSections(),
      el('h3', { textContent: 'Module quiz' }),
      renderQuiz(),
    );
  }

  return {
    refresh,
    setView(next) { view = { ...view, ...next }; render(); },
    unitChecksPassed,
    clear() { state = null; pending.clear(); choices.clear(); quizChoices.clear(); outcomes.clear(); quizOutcome = null; root.replaceChildren(); },
    get state() { return state; },
  };
}
