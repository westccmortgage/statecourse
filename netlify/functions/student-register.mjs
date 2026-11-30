import {withLambda} from '@netlify/aws-lambda-compat';
import { parseJson, requireSameOrigin } from "./_lib/http.mjs";
import { registerStudent, sessionCookies, sessionResponse } from "./_lib/student-session.mjs";

import { nmlsContext } from "../../public/statecourse/student/nmls-instructions/paths.mjs";
import { reserveRegistration, claimIntake, intakeCookie } from "./_lib/nmls-intake.mjs";

const handler = async (event) => {
  try {
    if (event.httpMethod !== "POST") throw Object.assign(new Error("method_not_allowed"),{ statusCode:405 });
    requireSameOrigin(event);
    const input = parseJson(event);
    await reserveRegistration(event, input);
    const result = await registerStudent(input);
    const cookies = result.session ? sessionCookies(result.session) : [];
    if (result.session && (nmlsContext(input.returnTo) || /^nmls-/.test(input.courseId)) && await claimIntake(event, result.student.id, result.student.email)) cookies.push(intakeCookie());
    return sessionResponse(
      201,
      { student:result.student, confirmationRequired:result.confirmationRequired },
      cookies
    );
  } catch (error) {
    const status = Number(error?.statusCode) || 500;
    if (status >= 500) {
      /* Names only, never values: which Supabase-related variables this runtime can actually
         see. Diagnoses the "configured in the UI but absent at runtime" class of failure. */
      console.error("Student registration endpoint error", error?.message);
    }
    return sessionResponse(status,{ error:status >= 500 ? "student_registration_unavailable" : error.message });
  }
};


// Keep the existing Lambda handler contract on the modern Netlify runtime.
export {handler as legacyHandler};
export default withLambda(handler);
