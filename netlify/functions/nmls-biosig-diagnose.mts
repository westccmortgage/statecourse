import { requireStudentSession } from './_lib/student-session.mjs';
import { requireSameOrigin } from './_lib/http.mjs';
import { biosigConfig } from '../../config/nmls/biosig.mjs';
import { NMLS_TRAINING_COURSE } from '../../config/nmls-course-identity.mjs';
import { NMLS_CREDIT_REVIEW } from '../../config/nmls/credit-review.mjs';
import { biosigHelper, buildInboundUrl, CHALLENGE_ARGUMENT, parseSsoResponseXml } from './_lib/biosig/sso.mjs';

// TEMPORARY owner-only diagnostic. Builds a BioSig argument string for the NMLS course with
// overridable d-fields, sends it to BSI, and returns BSI's raw SSO_RESPONSE. It creates no
// challenge and writes nothing. Used to find the d5/d2 values BSI's sandbox accepts.
// Remove after diagnosing.
export const config = { path: '/api/nmls/biosig-diagnose' };
const OWNER = (email: string) => /^akanevsky1967(\+|@)/i.test(email) || ['westccmortgage@gmail.com', 'info@statecourse.com'].includes(email.toLowerCase());
const field = (value: unknown) => String(value ?? '').replace(/[&=\r\n]/g, ' ').replace(/\s+/g, ' ').trim();

export default async function handler(request: Request): Promise<Response> {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, private' });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  try {
    const event = { headers: Object.fromEntries(request.headers) };
    if (request.method !== 'POST') return reply(404, { error: 'not_found' });
    requireSameOrigin(event);
    const auth = await requireStudentSession(event);
    const email = String(auth.student?.email || auth.user?.email || '');
    if (!OWNER(email)) return reply(404, { error: 'not_found' });
    const bsi = biosigConfig();
    if (!bsi.ready) return reply(200, { ready: false, missing: bsi.missing });
    const envInfo = { environment: bsi.environment, inboundHost: (() => { try { return new URL(bsi.inboundUrl).host; } catch { return ''; } })(), keySize: bsi.keySize, testUidFormat: bsi.testUidFormat };

    const input = await request.json().catch(() => ({})) as Record<string, string>;
    const now = new Date();
    // Defaults match the live launch; any field may be overridden to probe BSI's validation.
    const f = {
      ls: input.ls ?? ('NMLS#' + NMLS_TRAINING_COURSE.providerId),
      as: input.as ?? 'CE-course',
      d1: input.d1 ?? String(now.getUTCFullYear()),
      d2: input.d2 ?? NMLS_CREDIT_REVIEW.applicationId,
      d3: input.d3 ?? 'Begin',
      d4: input.d4 ?? NMLS_CREDIT_REVIEW.title,
      d5: input.d5 ?? '8',
      uid: input.uid ?? 'StateCourse-999',
    };
    const base = biosigHelper(bsi).generateArgumentString(bsi.sharedCode, bsi.systemId, bsi.customerId, bsi.locale, bsi.newWindow,
      field('diagnostic@statecourse.com'), field('Diag'), field('Probe'), field(f.uid), now.toISOString());
    const args = `${base}&ls=${field(f.ls)}&as=${field(f.as)}&d1=${field(f.d1)}&d2=${field(f.d2)}&d3=${field(f.d3)}&d4=${field(f.d4)}&d5=${field(f.d5)}&${CHALLENGE_ARGUMENT}=00000000-0000-4000-8000-000000000000`;

    let response, bodyText = '';
    try { response = await fetch(buildInboundUrl(bsi, args), { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15000) }); bodyText = await response.text(); }
    catch (e) { return reply(200, { sent: f, fetchError: String((e as Error)?.message || e) }); }
    const sso = parseSsoResponseXml(bodyText);
    return reply(200, { env: envInfo, sent: { as: f.as, d2: f.d2, d3: f.d3, d4: f.d4, d5: f.d5, uid: f.uid }, httpStatus: response.status,
      sso: { status: sso.status, code: sso.code, message: sso.message, redirectHost: safeHost(sso.redirect) } });
  } catch (error) {
    return reply(200, { error: String((error as Error)?.message || error) });
  }
}
function safeHost(url: string): string { try { return new URL(url).host; } catch { return ''; } }
