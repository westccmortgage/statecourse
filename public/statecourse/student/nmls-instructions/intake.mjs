import { nmlsContext } from './paths.mjs';

export function mountIntake(doc, location, fetcher) {
  const get = id => doc.getElementById(id);
  const scope = nmlsContext(new URLSearchParams(location.search).get('next') || '/student/nmls-course/') || nmlsContext('/student/nmls-course/');
  if (scope.national) {
    get('courseScope').textContent = 'Course: National 8-hour Mortgage Continuing Education.';
    get('courseScope').hidden = false;
  }
  const rules = get('agree'), guide = get('guideAgree'), button = get('continue'), status = get('intakeStatus');
  let saving = false;
  const update = () => { button.disabled = saving || !rules.checked || !guide.checked; };
  rules.addEventListener('change', update);
  guide.addEventListener('change', update);
  update();
  get('consent').addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !rules.checked || !guide.checked) return;
    saving = true; update(); status.textContent = 'Saving your acknowledgments…';
    try {
      const response = await fetcher('/api/student/nmls/intake', {method:'POST', credentials:'same-origin',
        headers:{'content-type':'application/json'}, body:JSON.stringify({next:scope.path, rules:true, guide:true,
          rocsVersion:rules.value, guideVersion:guide.value})});
      if (!response.ok || (await response.json()).acknowledged !== true) throw Error();
      location.replace(scope.path);
    } catch {
      saving = false; update();
      status.textContent = 'Your acknowledgments could not be saved. Please try again.';
    }
  });
}
if (typeof document !== 'undefined') mountIntake(document, window.location, window.fetch.bind(window));
