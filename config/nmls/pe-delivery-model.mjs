// Delivery model for the 20-hour SAFE PE course, decided by the owner on 2026-12-01.
//
// Reading-first, with short instructor videos; no learner-to-learner channel and no live
// sessions. Modelled on approved 20-hour online instructor-led courses already on the market:
// short sections each followed by a check, a quiz per module, a small number of short written
// assignments reviewed by the instructor, final cases and a 25-question end-of-course exam,
// inside a fixed window of at most 14 calendar days.
//
// Everything here is derived from the authored units (config/nmls/pe-course/units.json), so
// the model cannot drift from the content under SME review. The minute split is a planning
// figure only: NMLS time is established by the timing study, not by this file.
import { PE_COURSE_UNITS } from './pe-course-definition.mjs';

export const PE_DELIVERY_RULES = Object.freeze({
  id: 'national-pe-oil-reading-first-v1',
  decidedOn: '2026-12-01',
  // Functional Specification v17, 4.3.5 / 4.3.6: each video or audio segment is 5 minutes or less.
  maxVideoSegmentSeconds: 300,
  introVideosPerUnit: 1,
  // 4.2(c): a course of 13 hours or more may not run beyond 14 calendar days from its start.
  maxWindowDays: 14,
  trackDays: Object.freeze([5, 10, 14]),
  daysToStartAfterPurchase: 30,
  plannedMinutes: 1000,
  categoryMinutes: Object.freeze({ federal_law: 150, ethics: 150, nontraditional: 100, elective: 600 }),
  // Short written responses a person reviews. One per major area of the course.
  instructorReviewedAssignmentUnits: Object.freeze(['3A', '4B', '5A', '6B', '7B']),
  finalCaseUnits: Object.freeze(['8B', '8C']),
  finalExam: Object.freeze({ questions: 25, bankSize: 50, passingCorrect: 18 }),
  learnerToLearnerInteraction: false,
  liveSessionsRequired: false,
  askInstructor: true,
  minutesValidatedByTimingStudy: false,
});

const VIDEO_MINUTES = PE_DELIVERY_RULES.maxVideoSegmentSeconds / 60;

// units.json minutes are [reading, case work, peer response, revision]. The last two belonged
// to the retired peer-and-revision design; their time moves to the intro video and the checks
// that follow each reading section, so every unit keeps its authored total.
export const PE_DELIVERY_UNITS = Object.freeze(PE_COURSE_UNITS.map(unit => {
  const [reading, caseWork, peer, revision] = unit.minutes;
  const freed = peer + revision;
  const assignment = PE_DELIVERY_RULES.instructorReviewedAssignmentUnits.includes(unit.unit);
  const finalCase = PE_DELIVERY_RULES.finalCaseUnits.includes(unit.unit);
  const minutes = Object.freeze({ introVideo: VIDEO_MINUTES, reading, caseWork, checks: freed - VIDEO_MINUTES });
  return Object.freeze({
    unit: unit.unit, module: unit.module, category: unit.category, title: unit.title,
    lessonPath: unit.lesson_path, sourceHash: unit.sourceHash, contentHash: unit.contentHash,
    plannedMinutes: reading + caseWork + freed, minutes,
    steps: Object.freeze([
      Object.freeze({ kind: 'intro-video', maxSeconds: PE_DELIVERY_RULES.maxVideoSegmentSeconds, recorded: false }),
      Object.freeze({ kind: 'reading-with-checks', read: unit.read }),
      Object.freeze(assignment
        ? { kind: 'written-assignment', reviewedBy: 'instructor', prompt: unit.task }
        : { kind: finalCase ? 'final-case' : 'case-activity', reviewedBy: 'automatic', prompt: unit.task }),
    ]),
  });
}));

export const PE_DELIVERY_MODULES = Object.freeze([...new Set(PE_DELIVERY_UNITS.map(unit => unit.module))].map(module => {
  const units = PE_DELIVERY_UNITS.filter(unit => unit.module === module);
  return Object.freeze({ module, category: units[0].category, units: Object.freeze(units.map(unit => unit.unit)),
    plannedMinutes: units.reduce((n, unit) => n + unit.plannedMinutes, 0), endsWith: 'module-quiz' });
}));

export function validatePeDeliveryModel(rules = PE_DELIVERY_RULES, units = PE_DELIVERY_UNITS, modules = PE_DELIVERY_MODULES) {
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };
  check(units.length === 25, 'unit_count');
  check(units.reduce((n, unit) => n + unit.plannedMinutes, 0) === rules.plannedMinutes, 'planned_minutes_total');
  for (const [category, expected] of Object.entries(rules.categoryMinutes))
    check(units.filter(unit => unit.category === category).reduce((n, unit) => n + unit.plannedMinutes, 0) === expected, `category_minutes:${category}`);
  check(rules.maxVideoSegmentSeconds <= 300, 'video_segment_over_five_minutes');
  check(rules.maxWindowDays <= 14 && rules.trackDays.every(days => Number.isInteger(days) && days >= 1 && days <= rules.maxWindowDays), 'track_outside_window');
  check(rules.learnerToLearnerInteraction === false && rules.liveSessionsRequired === false, 'interaction_decision_changed');
  check(rules.finalExam.questions === 25 && rules.finalExam.bankSize >= 2 * rules.finalExam.questions && rules.finalExam.passingCorrect <= rules.finalExam.questions, 'final_exam_shape');
  const known = new Set(units.map(unit => unit.unit));
  check(rules.instructorReviewedAssignmentUnits.length === 5 && new Set(rules.instructorReviewedAssignmentUnits).size === 5 && rules.instructorReviewedAssignmentUnits.every(id => known.has(id)), 'assignment_units');
  check(rules.finalCaseUnits.length === 2 && rules.finalCaseUnits.every(id => known.has(id) && !rules.instructorReviewedAssignmentUnits.includes(id)), 'final_case_units');
  for (const unit of units) {
    const { introVideo, reading, caseWork, checks } = unit.minutes;
    check(introVideo + reading + caseWork + checks === unit.plannedMinutes, `unit_minutes:${unit.unit}`);
    check(introVideo * 60 <= rules.maxVideoSegmentSeconds && checks >= 1 && reading >= 1 && caseWork >= 1, `unit_split:${unit.unit}`);
    check(unit.steps.filter(step => step.kind === 'intro-video').length === rules.introVideosPerUnit && unit.steps.every(step => step.kind !== 'intro-video' || step.maxSeconds <= rules.maxVideoSegmentSeconds), `unit_video:${unit.unit}`);
    check(unit.steps.every(step => !/peer|discussion/.test(step.kind)), `unit_peer_step:${unit.unit}`);
    check(unit.steps.filter(step => step.reviewedBy === 'instructor').length === (rules.instructorReviewedAssignmentUnits.includes(unit.unit) ? 1 : 0), `unit_review:${unit.unit}`);
  }
  check(modules.length === 8 && modules.reduce((n, module) => n + module.plannedMinutes, 0) === rules.plannedMinutes && modules.every(module => module.endsWith === 'module-quiz'), 'modules');
  return problems;
}

const problems = validatePeDeliveryModel();
if (problems.length) throw new Error(`pe_delivery_model_invalid:${problems.join(',')}`);
