const base = 'https://statecourse.com';
const coursePath = '/student/nmls-course/';
const intake = '/student/nmls-instructions/';
const core = new Set(['nmls-course', 'nmls-training', 'nmls-demo', 'nmls-review', 'nmls-learning']);
export const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

function localPath(value) {
  if (typeof value !== 'string' || value.length > 2048 || !/^\/(?!\/)/.test(value) || /[\\\s#]/.test(value)) return null;
  try {
    const url = new URL(value, base);
    return url.origin === base ? url : null;
  } catch { return null; }
}

export function nmlsContext(value, nested = false) {
  const url = localPath(value);
  if (!url) return null;
  // Authorization codes and tokens must never travel in an instructions return URL.
  for (const key of ['code','access_token','refresh_token','token','token_hash','error_description']) if (url.searchParams.has(key)) url.searchParams.delete(key);
  const path = url.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '');
  const segment = path.split('/')[2];
  const query = url.searchParams;
  const course = query.get('course') || '';
  const mortgage = query.get('vertical') === 'mortgage';
  if (path === '/student/register' || path === '/student/sign-in') {
    if (nested) return null;
    let continuation = nmlsContext(query.get('return_to'), true);
    if (!continuation && /^nmls-/.test(course)) continuation = nmlsContext('/enroll/?course=' + encodeURIComponent(course), true);
    if (!continuation && mortgage) {
      const goal = query.get('goal');
      const selection = new URLSearchParams({vertical:'mortgage', goal:goal || ''});
      if (/^[A-Z]{2}$/.test(query.get('state') || '')) selection.set('state', query.get('state'));
      continuation = nmlsContext(['practice','licensed','renew'].includes(goal) ? '/student/start/?' + selection : coursePath, true);
    }
    if (!continuation) return null;
    if (!query.has('return_to')) query.set('return_to', continuation.target);
    return { ...continuation, path: url.pathname + url.search, account: path.endsWith('/register') ? 'register' : 'sign-in' };
  }
  const workspace = path === '/student/' + segment && core.has(segment);
  const selection = path === '/student/start' && mortgage;
  const offer = path === '/enroll' && /^nmls-/.test(course);
  if (!workspace && !selection && !offer) return null;
  const id = query.get('enrollment_id');
  const target = segment === 'nmls-demo' ? coursePath : url.pathname + url.search;
  return { path: target, target, enrollmentId: workspace && uuid(id) ? id.toLowerCase() : null,
    national: ['nmls-course','nmls-training','nmls-demo'].includes(segment) ||
      (selection && ['renew','practice'].includes(query.get('goal'))) || (offer && course === 'nmls-ce-2026-comprehensive-8') };
}

export function intakePath(next) {
  return intake + '?next=' + encodeURIComponent(nmlsContext(next)?.path || coursePath);
}
