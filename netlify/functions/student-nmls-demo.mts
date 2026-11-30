import { studentJsonRequest } from './_lib/student-json-adapter.mjs';
import { requireStudentSession, sessionCookies, sessionResponse } from './_lib/student-session.mjs';
import { studentDemo } from './_lib/biosig/student-demo.mjs';

export const config = { path: '/api/student/nmls/demo' };
export default function demo(request: Request) {
  return studentJsonRequest(request, ['POST'], async event => {
    let cookies: string[] = [];
    try {
      const auth = await requireStudentSession(event);
      if (auth.refreshedSession) cookies = sessionCookies(auth.refreshedSession);
      return sessionResponse(200, await studentDemo(auth.student, JSON.parse(event.body)), cookies);
    } catch (error) {
      const code = (error as Error).message;
      const allowed = ['invalid_request', 'rules_agreement_required', 'course_access_unavailable',
        'student_auth_required', 'invalid_student_session', 'biosig_not_configured',
        'biosig_identifier_unavailable', 'biosig_launch_unavailable', 'nmls_training_gate_closed'];
      return sessionResponse(Number((error as { statusCode?: number }).statusCode) || 503,
        { error: allowed.includes(code) ? code : 'course_temporarily_unavailable' }, cookies);
    }
  });
}
