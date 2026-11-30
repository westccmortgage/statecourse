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
      const student = { ...auth.student, email_confirmed_at: auth.user.email_confirmed_at };
      return sessionResponse(200, await studentDemo(student, JSON.parse(event.body)), cookies);
    } catch (error) {
      const code = (error as Error).message;
      const allowed = ['invalid_request', 'rules_agreement_required', 'biosig_instructions_required', 'course_access_unavailable', 'demo_access_restricted',
        'student_auth_required', 'invalid_student_session', 'biosig_not_configured',
        'biosig_identifier_unavailable', 'biosig_launch_unavailable', 'biosig_course_configuration_invalid', 'biosig_request_declined', 'nmls_training_gate_closed'];
      return sessionResponse(Number((error as { statusCode?: number }).statusCode) || 503,
        { error: allowed.includes(code) ? code : 'course_temporarily_unavailable' }, cookies);
    }
  });
}
