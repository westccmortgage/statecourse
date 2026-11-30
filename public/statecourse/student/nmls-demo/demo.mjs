const el = id => document.getElementById(id);
const configurationMessage = 'Please contact StateCourse. This course has been misconfigured.';
const identityMessage = 'Your identity check could not be completed. The NMLS BioSig-ID Help Desk can help.';
class StudentMessage extends Error {
  constructor(message, contact = null) { super(message); this.contact = contact; }
}
const messages = {
  biosig_course_configuration_invalid: configurationMessage,
  biosig_request_declined: identityMessage,
  biosig_not_configured: configurationMessage,
  biosig_identifier_unavailable: 'Your demonstration identifier could not be assigned. Please try again.',
  biosig_launch_unavailable: 'BioSig-ID could not open this check. Your earlier checks are saved. Please try again.',
  nmls_training_gate_closed: 'Enrollment for this demonstration is temporarily unavailable.',
  rules_agreement_required: 'Read and accept the Rules of Conduct to begin.',
  biosig_instructions_required: 'Read and acknowledge the BioSig-ID first-time enrollment instructions before starting Begin. Refresh this page to see them.',
};
let nextStep = null;
let busy = false;
let rulesRequired = true;
let guideRequired = true;

function updateConsentButton() {
  el('consent').querySelector('button').disabled = busy ||
    (rulesRequired && !el('agree').checked) || (guideRequired && !el('guideAgree').checked);
}

function show(data) {
  el('courseContact').hidden = true;
  el('identityHelp').hidden = false;
  nextStep = data.next;
  rulesRequired = !data.acceptedAt;
  guideRequired = data.instructionsRequired === true;
  el('demoNote').hidden = false;
  const reader = el('ruleReader');
  el('rules').hidden = false;
  reader.toggleAttribute('open', rulesRequired);
  el('rulesAcknowledgment').hidden = !rulesRequired;
  el('agree').disabled = !rulesRequired;
  el('guideStep').hidden = !guideRequired;
  el('guideReader').toggleAttribute('open', guideRequired);
  el('guideAgree').disabled = !guideRequired;
  el('consent').hidden = !rulesRequired && !guideRequired;
  el('checkpoints').hidden = rulesRequired || guideRequired;
  updateConsentButton();
  el('status').textContent = data.acceptedAt ? 'Your Rules of Conduct acceptance is recorded.' : '';
  const done = data.steps.filter(step => step.verified).length;
  el('count').textContent = 'View checkpoints (' + done + ' of ' + data.steps.length + ' verified)';
  el('steps').replaceChildren(...data.steps.map(step => {
    const item = document.createElement('li');
    item.textContent = step.name + (step.verified ? ' — verified' : '');
    if (step.name === nextStep) item.setAttribute('aria-current', 'step');
    return item;
  }));
  el('launch').hidden = !nextStep || rulesRequired || guideRequired;
  if (nextStep) el('launch').textContent = 'Start BioSig-ID · ' + nextStep;
  el('lessonLink').hidden = !data.lessons;
  if (data.lessons) el('lessons').href = data.lessons;
}

async function requestStep(action, extra) {
  const response = await fetch('/api/student/nmls/demo', { method: 'POST', credentials: 'same-origin',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...extra }) });
  if (response.status === 401) {
    location.replace('/student/sign-in/?return_to=%2Fstudent%2Fnmls-course%2F');
    return null;
  }
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new StudentMessage(action === 'launch' ? configurationMessage : 'Your course could not be loaded. Please contact StateCourse.', 'course');
  }
  if (response.status === 403 && data.error === 'demo_access_restricted') {
    location.replace('/student/nmls-course/');
    return null;
  }
  if (!response.ok) {
    const message = Object.hasOwn(messages, data.error) ? messages[data.error] : 'Your course could not be opened. Please contact StateCourse.';
    const courseIssue = !Object.hasOwn(messages, data.error) ||
      ['biosig_course_configuration_invalid','biosig_not_configured','nmls_training_gate_closed'].includes(data.error);
    throw new StudentMessage(message, courseIssue ? 'course' : 'nmls');
  }
  return data;
}

async function perform(action, extra = {}) {
  if (busy) return;
  busy = true;
  el('launch').disabled = true;
  el('consent').querySelector('button').disabled = true;
  el('retry').hidden = true;
  try {
    let data = await requestStep(action, extra);
    if (!data) return;
    if (action === 'accept' && data.acceptedAt && data.instructionsRequired === false && data.next === 'Begin') {
      show(data);
      el('status').textContent = 'Opening BioSig-ID…';
      data = await requestStep('launch', { step: 'Begin' });
      if (!data) return;
    }
    if (data.redirect) { location.assign(data.redirect); return; }
    show(data);
  } catch (error) {
    const known = error instanceof StudentMessage;
    const courseIssue = known ? error.contact === 'course' : action !== 'launch';
    el('status').textContent = known ? error.message : courseIssue ? 'Your course could not be loaded. Please contact StateCourse.' : identityMessage;
    el('courseContact').hidden = !courseIssue;
    el('identityHelp').hidden = courseIssue;
    el('retry').hidden = false;
  } finally {
    busy = false;
    el('launch').disabled = false;
    updateConsentButton();
  }
}
el('consent').addEventListener('submit', event => {
  event.preventDefault();
  if ((rulesRequired && !el('agree').checked) || (guideRequired && !el('guideAgree').checked)) return;
  perform('accept', { agreed: rulesRequired && el('agree').checked, version: '4',
    instructionsReadVersion: guideRequired && el('guideAgree').checked ? el('guideAgree').value : undefined });
});
el('agree').addEventListener('change', updateConsentButton);
el('guideAgree').addEventListener('change', updateConsentButton);
el('launch').addEventListener('click', () => perform('launch', { step: nextStep }));
el('retry').addEventListener('click', () => perform('status'));
window.addEventListener('pageshow', () => perform('status'));
