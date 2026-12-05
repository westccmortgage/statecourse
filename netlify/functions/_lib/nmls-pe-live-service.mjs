// Live (synchronous) text room for one PE course roster.
//
// The teaching workbench carries the threaded, asynchronous exchange (submission, peer
// response, instructor feedback, revision). This room is the real-time channel between
// the assigned instructor and the enrolled learners while they are in the course at the
// same time. A message is a conversation record only: it never counts as observed time,
// teaching evidence, credit, a certificate or banking.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = value => typeof value === 'string' && UUID.test(value);
const invalid = () => { throw new Error('pe_course_invalid_request'); };
const unavailable = () => { throw new Error('pe_course_unavailable'); };
const exact = (value, keys) => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

export const PE_LIVE_MESSAGE_LIMIT = 2000;
export const PE_LIVE_PAGE_LIMIT = 200;

export function validatePeLiveRequest(input, role) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || !['student', 'instructor'].includes(role)) invalid();
  if (!['live-poll', 'live-send'].includes(input.operation) || !uuid(input.courseId)) invalid();
  const keys = input.operation === 'live-send'
    ? ['operation', 'courseId', 'after', 'actorId', 'requestId', 'text']
    : ['operation', 'courseId', 'after'];
  if (Reflect.ownKeys(input).length !== keys.length || keys.some(key => !Object.hasOwn(input, key))) invalid();
  if (!Number.isSafeInteger(input.after) || input.after < 0) invalid();
  if (input.operation === 'live-send') {
    if (!uuid(input.actorId) || !uuid(input.requestId) || typeof input.text !== 'string') invalid();
    const text = input.text.trim();
    if (text.length < 1 || text.length > PE_LIVE_MESSAGE_LIMIT) invalid();
    return { ...input, text };
  }
  return input;
}

// The database answer is re-checked field by field before anything reaches a browser:
// an unexpected key, another course, another caller or a true credit flag fails closed.
export function validatePeLiveState(state, actorId, courseId, role, after) {
  const keys = ['schemaVersion', 'courseId', 'actorId', 'role', 'serverAt', 'messages', 'present', 'creditEligible', 'certificateEligible', 'bankingEligible'];
  if (!exact(state, keys) || state.schemaVersion !== 1 || state.courseId !== courseId || state.actorId !== actorId || state.role !== role ||
      !Number.isFinite(Date.parse(state.serverAt)) || !Array.isArray(state.messages) || !Array.isArray(state.present) ||
      state.messages.length > PE_LIVE_PAGE_LIMIT || state.creditEligible !== false || state.certificateEligible !== false || state.bankingEligible !== false) unavailable();
  let last = after;
  for (const message of state.messages) {
    if (!exact(message, ['sequence', 'actorId', 'role', 'text', 'sentAt']) || !Number.isSafeInteger(message.sequence) || message.sequence <= last ||
        !uuid(message.actorId) || !['student', 'instructor'].includes(message.role) || typeof message.text !== 'string' ||
        message.text.length < 1 || message.text.length > PE_LIVE_MESSAGE_LIMIT || !Number.isFinite(Date.parse(message.sentAt)) ||
        Date.parse(message.sentAt) > Date.parse(state.serverAt)) unavailable();
    last = message.sequence;
  }
  const seen = new Set();
  for (const person of state.present) {
    if (!exact(person, ['actorId', 'role']) || !uuid(person.actorId) || !['student', 'instructor'].includes(person.role) || seen.has(person.actorId)) unavailable();
    seen.add(person.actorId);
  }
  if (!seen.has(actorId) || state.present.filter(person => person.role === 'instructor').length > 1) unavailable();
  return {
    schemaVersion: 1, courseId, actorId, role, serverAt: state.serverAt,
    messages: state.messages.map(({ sequence, actorId: from, role: fromRole, text, sentAt }) => ({ sequence, actorId: from, role: fromRole, text, sentAt })),
    present: state.present.map(({ actorId: who, role: whoRole }) => ({ actorId: who, role: whoRole })),
    instructorPresent: state.present.some(person => person.role === 'instructor'),
    creditEligible: false, certificateEligible: false, bankingEligible: false,
  };
}

export async function executePeLive(input, actorId, role, { rpc }) {
  if (!uuid(actorId)) throw new Error('pe_course_access_denied');
  const { actorId: expectedActor, ...request } = validatePeLiveRequest(input, role);
  if (expectedActor && expectedActor !== actorId) throw new Error('pe_course_access_denied');
  const result = await rpc('pe_course_live', { p_actor_id: actorId, p_role: role, p_request: request });
  return validatePeLiveState(result, actorId, request.courseId, role, request.after);
}
