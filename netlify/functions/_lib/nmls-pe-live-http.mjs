import { requireStudentSession, sessionCookies } from './student-session.mjs';
import { requireStaff } from './staff-session.mjs';
import { requireSameOrigin } from './http.mjs';
import { rpc } from './db.mjs';
import { peCoursePublicError } from './nmls-pe-course-service.mjs';
import { executePeLive } from './nmls-pe-live-service.mjs';

// Same boundary as the teaching workbench endpoint: default-off flag, POST only, same
// origin, small JSON body, the learner's own session or a named instructor's staff session.
// Dependency injection is local-test only; production exports use these exact defaults.
export function createPeLiveHandler(role, deps = {}) {
  const authenticate = deps.authenticate || (role === 'student' ? requireStudentSession : async event => (await requireStaff(event, ['instructor'])).auth);
  const callRpc = deps.rpc || rpc;
  // The live room lets learners read each other. It needs its own switch in addition to the course flag.
  const enabled = deps.enabled || (() => process.env.STATECOURSE_PE_COURSE_ENABLED === 'true' && process.env.STATECOURSE_PE_LIVE_ROOM_ENABLED === 'true');
  const origin = deps.sameOrigin || requireSameOrigin;
  return async request => {
    const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, private', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow' });
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (!enabled()) return reply(404, { error: 'pe_course_disabled' });
    if (request.method !== 'POST') { headers.set('allow', 'POST'); return reply(405, { error: 'method_not_allowed' }); }
    try {
      const url = new URL(request.url);
      const event = { httpMethod: request.method, path: url.pathname, rawUrl: request.url,
        queryStringParameters: Object.fromEntries(url.searchParams), headers: Object.fromEntries(request.headers) };
      origin(event);
      if (!/^application\/json(?:\s*;\s*charset="?utf-8"?)?\s*$/i.test(request.headers.get('content-type') || '')) return reply(415, { error: 'json_required' });
      const raw = await request.text();
      if (new TextEncoder().encode(raw).length > 16384) return reply(413, { error: 'request_too_large' });
      event.body = raw;
      let input; try { input = JSON.parse(raw); } catch { return reply(400, { error: 'invalid_json' }); }
      const auth = await authenticate(event);
      if (auth.refreshedSession) for (const cookie of sessionCookies(auth.refreshedSession)) headers.append('set-cookie', cookie);
      return reply(200, await executePeLive(input, auth.student.id, role, { rpc: callRpc }));
    } catch (error) { const result = peCoursePublicError(error); return reply(result.status, result.body); }
  };
}
