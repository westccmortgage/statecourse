import {withLambda} from '@netlify/aws-lambda-compat';
import { parseJson, requireSameOrigin } from "./_lib/http.mjs";
import { checkAccountEntry, claimIntake, intakeCookie } from "./_lib/nmls-intake.mjs";
import { nmlsContext } from "../../public/statecourse/student/nmls-instructions/paths.mjs";
import { clearSessionCookies, requireStudentSession, sessionCookies, sessionResponse, signInStudent, signOutStudent } from "./_lib/student-session.mjs";

const handler = async (event) => {
  try {
    if (event.httpMethod === "GET") {
      const auth = await requireStudentSession(event);
      return sessionResponse(200,{ student:auth.student },auth.refreshedSession ? sessionCookies(auth.refreshedSession) : []);
    }
    if (event.httpMethod === "POST") {
      requireSameOrigin(event);
      const input = parseJson(event);
      await checkAccountEntry(event, input.returnTo, input.email);
      const result = await signInStudent(input.email,input.password);
      const cookies = sessionCookies(result.session);
      if (nmlsContext(input.returnTo) && await claimIntake(event, result.student.id, result.student.email)) cookies.push(intakeCookie());
      return sessionResponse(200, {student:result.student}, cookies);
    }
    if (event.httpMethod === "DELETE") {
      requireSameOrigin(event);
      await signOutStudent(event);
      return sessionResponse(200,{ ok:true },[...clearSessionCookies(), intakeCookie()]);
    }
    throw Object.assign(new Error("method_not_allowed"),{ statusCode:405 });
  } catch (error) {
    const status = Number(error?.statusCode) || 500;
    if (status >= 500) console.error("Student session endpoint error",error?.message);
    return sessionResponse(status,{ error:status >= 500 ? "student_auth_unavailable" : error.message },status === 401 ? clearSessionCookies() : []);
  }
};

// Keep the existing Lambda handler contract on the modern Netlify runtime.
export {handler as legacyHandler};
export default withLambda(handler);
