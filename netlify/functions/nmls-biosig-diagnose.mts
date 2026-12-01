import { requireStudentSession } from './_lib/student-session.mjs';
import { requireSameOrigin } from './_lib/http.mjs';
import { biosigConfig } from '../../config/nmls/biosig.mjs';
import { NMLS_TRAINING_COURSE } from '../../config/nmls-course-identity.mjs';
import { buildInboundUrl, buildNmlsArgumentString, parseArgumentString, parseSsoResponseXml, readBiosigCourse } from './_lib/biosig/sso.mjs';

// TEMPORARY owner-only diagnostic. Builds the NMLS course BioSig argument string exactly as
// the real launch does, sends it to BSI, and returns BSI's raw SSO_RESPONSE plus the d-field
// values we sent (course parameters, not student data). It creates no challenge, writes
// nothing, and uses a fixed throwaway identifier. Remove after diagnosing.
export const config = { path: '/api/nmls/biosig-diagnose' };
const OWNER = (email: string) => /^akanevsky1967(\+|@)/i.test(email) || ['westccmortgage@gmail.com', 'info@statecourse.com'].includes(email.toLowerCase());

export default async function handler(request: Request): Promise<Response> {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, private' });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  const notFound = () => new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } });
  try {
    const event = { headers: Object.fromEntries(request.headers) };
    if (request.method !== 'POST') return notFound();
    requireSameOrigin(event);
    const auth = await requireStudentSession(event);
    const email = String(auth.student?.email || auth.user?.email || '');
    if (!OWNER(email)) return notFound();
    const bsi = biosigConfig();
    if (!bsi.ready) return reply(200, { ready: false, missing: bsi.missing });
    const course = await readBiosigCourse(NMLS_TRAINING_COURSE.id, NMLS_TRAINING_COURSE.version);
    const args = buildNmlsArgumentString(bsi, { email: 'diagnostic@statecourse.com', firstName: 'Diag', lastName: 'Probe',
      uid: 'StateCourse-999', d3: 'Begin', course, challengeId: '00000000-0000-4000-8000-000000000000' });
    const keyed = parseArgumentString(args);
    const sent = { ls: keyed.ls, as: keyed.as, d1: keyed.d1, d2: keyed.d2, d3: keyed.d3, d4: keyed.d4, d5: keyed.d5, uid: keyed.uid };
    let response, bodyText = '';
    try { response = await fetch(buildInboundUrl(bsi, args), { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15000) }); bodyText = await response.text(); }
    catch (e) { return reply(200, { ready: true, sent, fetchError: String((e as Error)?.message || e) }); }
    const sso = parseSsoResponseXml(bodyText);
    return reply(200, { ready: true, sent, httpStatus: response.status,
      sso: { status: sso.status, code: sso.code, message: sso.message, redirectHost: safeHost(sso.redirect) }, rawSample: bodyText.slice(0, 400) });
  } catch (error) {
    return reply(200, { error: String((error as Error)?.message || error) });
  }
}
function safeHost(url: string): string { try { return new URL(url).host; } catch { return ''; } }
