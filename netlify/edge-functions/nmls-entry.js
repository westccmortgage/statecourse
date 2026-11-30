import { nmlsContext, intakePath } from '../../public/statecourse/student/nmls-instructions/paths.mjs';

export const config = {path:[
  '/student/sign-in', '/student/sign-in/', '/student/sign-in/index.html',
  '/student/register', '/student/register/', '/student/register/index.html',
  '/student/start', '/student/start/', '/student/start/index.html',
  '/student/nmls-course', '/student/nmls-course/', '/student/nmls-course/index.html',
  '/student/nmls-training', '/student/nmls-training/', '/student/nmls-training/index.html',
  '/student/nmls-review', '/student/nmls-review/', '/student/nmls-review/index.html',
  '/enroll', '/enroll/', '/enroll/index.html',
]};

export default async function nmlsEntry(request, context) {
  const url = new URL(request.url);
  const scope = nmlsContext(url.pathname + url.search);
  if (!scope) return;
  const headers = new Headers({'cache-control':'private, no-store', 'referrer-policy':'same-origin'});
  const redirect = path => {
    headers.set('location', new URL(path, url.origin).href);
    return new Response(null, {status:303, headers});
  };
  const cookie = request.headers.get('cookie') || '';
  if (!/(?:^|;\s*)__Host-sc_(?:nmls_read|access|refresh)=/.test(cookie)) return redirect(intakePath(scope.path));
  try {
    const endpoint = new URL('/api/student/nmls/intake', url.origin);
    endpoint.searchParams.set('next', scope.path);
    const check = await fetch(endpoint, {headers:{cookie}, redirect:'error', signal:AbortSignal.timeout(12000)});
    if (check.status === 403) return redirect('/student/');
    if (!check.ok) throw Error();
    const state = await check.json();
    const cookies = check.headers.getSetCookie();
    for (const value of cookies) headers.append('set-cookie', value);
    if (!state.acknowledged) return redirect(intakePath(scope.path));
    if (scope.account && !url.searchParams.has('return_to')) return redirect(scope.path);
    if (!state.signedIn && !scope.account && /^\/student\/nmls-/.test(scope.target)) {
      return redirect('/student/sign-in/?return_to=' + encodeURIComponent(scope.target));
    }
    const response = await context.next();
    response.headers.set('cache-control', 'private, no-store');
    for (const value of cookies) response.headers.append('set-cookie', value);
    return response;
  } catch {
    return new Response('Your NMLS acknowledgments could not be checked. Reload to try again.', {status:503,headers});
  }
}
