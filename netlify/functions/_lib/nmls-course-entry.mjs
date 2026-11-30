import { NMLS_TRAINING_COURSE as course } from '../../../config/nmls-course-identity.mjs';
import { NMLS_CREDIT_REVIEW as review } from '../../../config/nmls/credit-review.mjs';
import { dbRequest, rpc } from './db.mjs';

const demoEmails = new Set(['eight_test_1@statecourse.com', 'eight_test_2@statecourse.com']);

export const isMortgageDemoEmail = email => typeof email === 'string' && demoEmails.has(email.trim().toLowerCase());
export const isMortgageDemoUser = user => Boolean(user?.email_confirmed_at) && isMortgageDemoEmail(user.email);

// The identity comes from Supabase Auth. The browser cannot select a reviewer role,
// enrollment or accelerated course by supplying an email or a return URL.
export async function mortgageCourseDestination(user, { request = dbRequest, enroll = rpc } = {}) {
  if (isMortgageDemoUser(user)) return '/student/nmls-demo/';
  const scope = 'student_id=eq.' + encodeURIComponent(user.id) + '&course_id=eq.' + course.id +
    '&course_version=eq.' + course.version + '&enrollment_origin=eq.training';
  const assigned = await request('enrollments?' + scope +
    '&review_role=in.(student_reviewer,regulator_reviewer)&select=id,status,expires_at&order=created_at.asc');
  // A reviewer can also have an older practice enrollment. Their assigned course wins.
  if (assigned.length) {
    const active = assigned.filter(row => row.status === 'active' && (!row.expires_at || Date.parse(row.expires_at) > Date.now()));
    if (active.length !== 1) return '/student/';
    return review.route + '?enrollment_id=' + encodeURIComponent(active[0].id);
  }
  const { enrollment } = await enroll('nmls_training_enroll', { p_student_id: user.id });
  if (!enrollment || enrollment.student_id !== user.id || enrollment.course_id !== course.id ||
      enrollment.course_version !== course.version || enrollment.enrollment_origin !== 'training' ||
      enrollment.compliance_credit_eligible !== false || enrollment.status !== 'active') {
    throw Object.assign(new Error('nmls_training_access_denied'), { statusCode: 403 });
  }
  const route = Object.hasOwn(review.roles, enrollment.review_role) ? review.route : course.studentRoute;
  return route + '?enrollment_id=' + encodeURIComponent(enrollment.id);
}
