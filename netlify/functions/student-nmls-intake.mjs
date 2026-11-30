import { nmlsContext } from '../../public/statecourse/student/nmls-instructions/paths.mjs';
import { requireSameOrigin } from './_lib/http.mjs';
import { requireStudentSession, sessionCookies } from './_lib/student-session.mjs';
import { accountAcknowledged, courseAcknowledged, hasPending, ownsMortgageEnrollment, intakeCookie, recordIntake } from './_lib/nmls-intake.mjs';

export const config = {path:'/api/student/nmls/intake'};

export default async function intake(request) {
  const headers = new Headers({'content-type':'application/json', 'cache-control':'private, no-store', 'x-content-type-options':'nosniff'});
  const reply = (status, body) => new Response(JSON.stringify(body), {status, headers});
  const event = {headers:Object.fromEntries(request.headers)};
  try {
    if (!['GET','POST'].includes(request.method)) return reply(405, {error:'method_not_allowed'});
    let input;
    if (request.method === 'POST') {
      requireSameOrigin(event);
      if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415, {error:'json_required'});
      const body = await request.text();
      if (body.length > 4096) return reply(413, {error:'request_too_large'});
      try { input = JSON.parse(body); } catch { return reply(400, {error:'invalid_request'}); }
    }
    const scope = nmlsContext(input?.next ?? new URL(request.url).searchParams.get('next'));
    if (!scope) return reply(400, {error:'invalid_nmls_path'});
    let auth = null;
    if (scope.account !== 'register' && /(?:^|;\s*)__Host-sc_(access|refresh)=/.test(event.headers.cookie || '')) {
      try { auth = await requireStudentSession(event); }
      catch (error) { if (error.statusCode !== 401) throw error; }
      if (auth?.refreshedSession) for (const value of sessionCookies(auth.refreshedSession)) headers.append('set-cookie', value);
    }
    const id = auth?.student.id;
    if (id && scope.enrollmentId && !await ownsMortgageEnrollment(id, scope.enrollmentId)) return reply(403, {error:'enrollment_unavailable'});
    if (request.method === 'POST') {
      const token = await recordIntake(input, id);
      headers.append('set-cookie', intakeCookie(id ? '' : token));
      return reply(201, {acknowledged:true, signedIn:Boolean(id)});
    }
    const acknowledged = id ? (scope.enrollmentId ? await courseAcknowledged(id, scope.enrollmentId) : await accountAcknowledged(id)) : await hasPending(event, undefined, scope.account === 'register');
    return reply(200, {acknowledged, signedIn:Boolean(id)});
  } catch (error) {
    const status = Number(error.statusCode) || 503;
    return reply(status, {error:status >= 500 ? 'intake_temporarily_unavailable' : error.message});
  }
}
