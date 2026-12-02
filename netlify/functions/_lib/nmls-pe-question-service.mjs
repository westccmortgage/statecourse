// "Ask your instructor": a private written thread between one learner and the assigned
// instructor of a PE course. A learner receives only their own thread; the instructor
// receives every thread of the roster. Nothing here is teaching evidence, time or credit.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = value => typeof value === 'string' && UUID.test(value);
const invalid = () => { throw new Error('pe_course_invalid_request'); };
const unavailable = () => { throw new Error('pe_course_unavailable'); };
const exact = (value, keys) => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

export const PE_QUESTION_LIMIT = 4000;
export const PE_QUESTION_PAGE_LIMIT = 500;

export function validatePeQuestionRequest(input, role) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || !['student', 'instructor'].includes(role)) invalid();
  if (!['question-list', 'question-send'].includes(input.operation) || !uuid(input.courseId)) invalid();
  const keys = input.operation === 'question-list' ? ['operation', 'courseId']
    : role === 'instructor' ? ['operation', 'courseId', 'actorId', 'requestId', 'text', 'learnerId']
    : ['operation', 'courseId', 'actorId', 'requestId', 'text'];
  if (Reflect.ownKeys(input).length !== keys.length || keys.some(key => !Object.hasOwn(input, key))) invalid();
  if (input.operation === 'question-list') return input;
  if (!uuid(input.actorId) || !uuid(input.requestId) || typeof input.text !== 'string') invalid();
  if (role === 'instructor' && !uuid(input.learnerId)) invalid();
  const text = input.text.trim();
  if (text.length < 1 || text.length > PE_QUESTION_LIMIT) invalid();
  return { ...input, text };
}

// Re-checked field by field before anything reaches a browser. For a learner, a message
// that belongs to anybody else's thread makes the whole answer fail closed.
export function validatePeQuestionState(state, actorId, courseId, role) {
  const keys = ['schemaVersion', 'courseId', 'actorId', 'role', 'serverAt', 'messages', 'creditEligible', 'certificateEligible', 'bankingEligible'];
  if (!exact(state, keys) || state.schemaVersion !== 1 || state.courseId !== courseId || state.actorId !== actorId || state.role !== role ||
      !Number.isFinite(Date.parse(state.serverAt)) || !Array.isArray(state.messages) || state.messages.length > PE_QUESTION_PAGE_LIMIT ||
      state.creditEligible !== false || state.certificateEligible !== false || state.bankingEligible !== false) unavailable();
  let last = 0;
  for (const message of state.messages) {
    if (!exact(message, ['sequence', 'learnerId', 'actorId', 'role', 'text', 'sentAt']) || !Number.isSafeInteger(message.sequence) || message.sequence <= last ||
        !uuid(message.learnerId) || !uuid(message.actorId) || !['student', 'instructor'].includes(message.role) || typeof message.text !== 'string' ||
        message.text.length < 1 || message.text.length > PE_QUESTION_LIMIT || !Number.isFinite(Date.parse(message.sentAt)) ||
        Date.parse(message.sentAt) > Date.parse(state.serverAt)) unavailable();
    if (message.role === 'student' && message.actorId !== message.learnerId) unavailable();
    if (role === 'student' && message.learnerId !== actorId) unavailable();
    if (role === 'instructor' && message.role === 'instructor' && message.actorId !== actorId) unavailable();
    last = message.sequence;
  }
  return {
    schemaVersion: 1, courseId, actorId, role, serverAt: state.serverAt,
    messages: state.messages.map(({ sequence, learnerId, actorId: from, role: fromRole, text, sentAt }) => ({ sequence, learnerId, actorId: from, role: fromRole, text, sentAt })),
    creditEligible: false, certificateEligible: false, bankingEligible: false,
  };
}

export async function executePeQuestion(input, actorId, role, { rpc }) {
  if (!uuid(actorId)) throw new Error('pe_course_access_denied');
  const { actorId: expectedActor, ...request } = validatePeQuestionRequest(input, role);
  if (expectedActor && expectedActor !== actorId) throw new Error('pe_course_access_denied');
  const result = await rpc('pe_course_question', { p_actor_id: actorId, p_role: role, p_request: request });
  return validatePeQuestionState(result, actorId, request.courseId, role);
}

// Instructor notices: new questions, written assignments and final cases on the assigned
// roster (database/drafts/pe-course-instructor-notices.sql). Instructor only. A notice
// carries no learner text; the work itself is read on the course page.
const NOTICE_KINDS = ['question', 'assignment', 'final_case'];
const UNIT = /^[1-8][A-E]$/;
export function validatePeNoticeRequest(input, role) {
  if (role !== 'instructor') throw new Error('pe_course_access_denied');
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || !uuid(input.courseId)) invalid();
  const keys = input.operation === 'notice-list' ? ['operation', 'courseId'] : input.operation === 'notice-seen' ? ['operation', 'courseId', 'seenThrough'] : invalid();
  if (Reflect.ownKeys(input).length !== keys.length || keys.some(key => !Object.hasOwn(input, key))) invalid();
  if (input.operation === 'notice-seen' && (!Number.isSafeInteger(input.seenThrough) || input.seenThrough < 0)) invalid();
  return input;
}
export function validatePeNoticeState(state, actorId, courseId) {
  if (!exact(state, ['schemaVersion', 'courseId', 'actorId', 'serverAt', 'seenThrough', 'unread', 'notices']) || state.schemaVersion !== 1 || state.courseId !== courseId ||
      state.actorId !== actorId || !Number.isFinite(Date.parse(state.serverAt)) || !Number.isSafeInteger(state.seenThrough) || state.seenThrough < 0 ||
      !Number.isSafeInteger(state.unread) || state.unread < 0 || !Array.isArray(state.notices) || state.notices.length > 200) unavailable();
  let last = 0;
  for (const n of state.notices) {
    if (!exact(n, ['sequence', 'kind', 'unitId', 'learnerId', 'createdAt', 'unread']) || !Number.isSafeInteger(n.sequence) || n.sequence <= last ||
        !NOTICE_KINDS.includes(n.kind) || (n.kind === 'question' ? n.unitId !== null : !UNIT.test(n.unitId || '')) || !uuid(n.learnerId) ||
        !Number.isFinite(Date.parse(n.createdAt)) || n.unread !== (n.sequence > state.seenThrough)) unavailable();
    last = n.sequence;
  }
  if (state.notices.filter(n => n.unread).length > state.unread) unavailable();
  return { courseId, actorId, serverAt: state.serverAt, seenThrough: state.seenThrough, unread: state.unread, notices: state.notices.map(n => ({ ...n })) };
}
export async function executePeNotice(input, actorId, role, { rpc }) {
  if (!uuid(actorId)) throw new Error('pe_course_access_denied');
  const request = validatePeNoticeRequest(input, role);
  return validatePeNoticeState(await rpc('pe_course_notice_command', { p_actor_id: actorId, p_role: role, p_request: request }), actorId, request.courseId);
}
