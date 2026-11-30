import { afterIntake, courseAcknowledged } from './_lib/nmls-intake.mjs';
import { withNmlsMedia } from './_lib/nmls-media.mjs';
import { requireStudentSession, sessionCookies } from './_lib/student-session.mjs';
import { requireSameOrigin } from './_lib/http.mjs';
import { rpc } from './_lib/db.mjs';
import { executeNmlsTraining, nmlsTrainingPublicError } from './_lib/nmls-training-service.mjs';

// Existing Supabase student authentication is intentionally retained. Free
// enrollment is provisioned separately; this endpoint cannot create purchases,
// CE policy/identity receipts, approvals, certificates or regulatory credit.
export const config = { path: '/api/student/nmls/training' };
const MAX_BYTES = 16_384;

export default async function handler(request: Request): Promise<Response> {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, private',
    'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow' });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (request.method !== 'POST') { headers.set('allow', 'POST'); return reply(405, { error: 'method_not_allowed' }); }
  try {
    const event = { headers: Object.fromEntries(request.headers) };
    requireSameOrigin(event);
    if (!/^application\/json(?:\s*;\s*charset="?utf-8"?)?\s*$/i.test(request.headers.get('content-type') || '')) return reply(415, { error: 'json_required' });
    if (Number(request.headers.get('content-length')) > MAX_BYTES) return reply(413, { error: 'request_too_large' });
    const chunks: Uint8Array[] = [], reader = request.body?.getReader(); let total = 0, input: unknown;
    try {
      if (reader) while (true) {
        const { done, value } = await reader.read(); if (done) break;
        total += value.byteLength;
        if (total > MAX_BYTES) { await reader.cancel().catch(() => {}); return reply(413, { error: 'request_too_large' }); }
        chunks.push(value);
      }
      input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    } catch { return reply(400, { error: 'invalid_json' }); }
    finally { reader?.releaseLock(); }
    const auth = await requireStudentSession(event);
    if (auth.refreshedSession) for (const cookie of sessionCookies(auth.refreshedSession)) headers.append('set-cookie', cookie);
    const snapshot = (input as { operation?: string } | null)?.operation === 'snapshot';
    const authorized = afterIntake((args: {p_enrollment_id:string}) => courseAcknowledged(auth.student.id, args.p_enrollment_id), rpc);
    const trainingRpc = async (name: string, args: unknown) => {
      const value = await authorized(name, args);
      // Older training bookmarks may point to a review enrollment. Its student
      // actions belong to the course service that enforces the identity checks.
      if (name === 'nmls_training_context' && !snapshot && value?.reviewRole === 'student_reviewer') {
        throw new Error('nmls_training_access_denied');
      }
      return value;
    };
    const result = await executeNmlsTraining(input, auth.student.id, { rpc: trainingRpc });
    return reply(result.status, await withNmlsMedia(result.body));
  } catch (error) {
    if ((error as Error)?.message === 'nmls_instructions_required') return reply(428, {error:'nmls_instructions_required'});
    const result = nmlsTrainingPublicError(error); return reply(result.status, result.body);
  }
}
