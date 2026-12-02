import test from 'node:test';
import assert from 'node:assert/strict';
import { PE_DELIVERY_RULES, PE_DELIVERY_UNITS, PE_DELIVERY_MODULES, validatePeDeliveryModel } from '../config/nmls/pe-delivery-model.mjs';
import { PE_COURSE_UNITS } from '../config/nmls/pe-course-definition.mjs';

test('the reading-first model keeps every authored unit and the full 1,000 planned minutes', () => {
  assert.deepEqual(validatePeDeliveryModel(), []);
  assert.equal(PE_DELIVERY_UNITS.length, 25);
  assert.equal(PE_DELIVERY_UNITS.reduce((n, u) => n + u.plannedMinutes, 0), 1000);
  for (const [i, unit] of PE_DELIVERY_UNITS.entries()) {
    assert.equal(unit.unit, PE_COURSE_UNITS[i].unit);
    assert.equal(unit.plannedMinutes * 60000, PE_COURSE_UNITS[i].plannedMs, `${unit.unit} keeps its authored total`);
    assert.equal(unit.contentHash, PE_COURSE_UNITS[i].contentHash, `${unit.unit} stays bound to the reviewed content`);
  }
  const minutes = category => PE_DELIVERY_UNITS.filter(u => u.category === category).reduce((n, u) => n + u.plannedMinutes, 0);
  assert.deepEqual([minutes('federal_law'), minutes('ethics'), minutes('nontraditional'), minutes('elective')], [150, 150, 100, 600], '3 + 3 + 2 + 12 hours at 50 minutes');
  assert.deepEqual(PE_DELIVERY_MODULES.map(m => [m.module, m.plannedMinutes]), [['PE01', 100], ['PE02', 100], ['PE03', 150], ['PE04', 150], ['PE05', 150], ['PE06', 150], ['PE07', 100], ['PE08', 100]]);
});

test('video stays short and small: one intro of at most five minutes per unit', () => {
  const videos = PE_DELIVERY_UNITS.flatMap(u => u.steps.filter(s => s.kind === 'intro-video'));
  assert.equal(videos.length, 25);
  assert.ok(videos.every(v => v.maxSeconds <= 300));
  assert.ok(videos.reduce((n, v) => n + v.maxSeconds, 0) <= 125 * 60, 'at most 125 minutes of video in the whole course');
  assert.ok(videos.every(v => v.recorded === false), 'no video is claimed as produced');
});

test('five written assignments go to the instructor; nothing goes to another learner', () => {
  const reviewed = PE_DELIVERY_UNITS.filter(u => u.steps.some(s => s.reviewedBy === 'instructor'));
  assert.deepEqual(reviewed.map(u => u.unit), ['3A', '4B', '5A', '6B', '7B']);
  assert.deepEqual([...new Set(reviewed.map(u => u.category))].sort(), ['elective', 'ethics', 'federal_law', 'nontraditional']);
  for (const unit of reviewed) assert.equal(unit.steps.find(s => s.kind === 'written-assignment').prompt, PE_COURSE_UNITS.find(u => u.unit === unit.unit).task, 'the prompt is the authored task, not new text');
  assert.deepEqual(PE_DELIVERY_UNITS.filter(u => u.steps.some(s => s.kind === 'final-case')).map(u => u.unit), ['8B', '8C']);
  assert.equal(JSON.stringify(PE_DELIVERY_UNITS).includes('"peer'), false);
  assert.equal(PE_DELIVERY_RULES.learnerToLearnerInteraction, false);
  assert.equal(PE_DELIVERY_RULES.liveSessionsRequired, false);
});

test('tracks stay inside the 14-day limit and the validator catches each broken rule', () => {
  assert.deepEqual([...PE_DELIVERY_RULES.trackDays], [5, 10, 14]);
  assert.equal(PE_DELIVERY_RULES.minutesValidatedByTimingStudy, false);
  const broken = change => { const rules = structuredClone(PE_DELIVERY_RULES); change(rules); return validatePeDeliveryModel(rules); };
  assert.deepEqual(broken(r => { r.trackDays = [5, 20]; }), ['track_outside_window']);
  assert.deepEqual(broken(r => { r.maxWindowDays = 21; }), ['track_outside_window']);
  assert.ok(broken(r => { r.maxVideoSegmentSeconds = 900; }).includes('video_segment_over_five_minutes'));
  assert.deepEqual(broken(r => { r.learnerToLearnerInteraction = true; }), ['interaction_decision_changed']);
  assert.ok(broken(r => { r.instructorReviewedAssignmentUnits = ['3A', '4B', '5A', '6B']; }).includes('assignment_units'));
  assert.ok(broken(r => { r.finalCaseUnits = ['8B', '3A']; }).includes('final_case_units'));
  assert.ok(broken(r => { r.plannedMinutes = 900; }).includes('planned_minutes_total'));
  const units = structuredClone(PE_DELIVERY_UNITS); units[0].steps.push({ kind: 'peer-response' });
  assert.ok(validatePeDeliveryModel(PE_DELIVERY_RULES, units).includes('unit_peer_step:1A'));
});

test('the database draft and the model name the same five assignment units', async () => {
  const fs = await import('node:fs/promises');
  const sql = await fs.readFile(new URL('../database/drafts/pe-course-workbench.sql', import.meta.url), 'utf8');
  const match = sql.match(/create function pe_course_assignment_unit\(p_unit_id text\)[^$]*\$\$select p_unit_id in \(([^)]*)\)\$\$/);
  assert.ok(match, 'the assignment-unit function is present');
  assert.deepEqual(match[1].split(',').map(x => x.trim().replace(/'/g, '')), [...PE_DELIVERY_RULES.instructorReviewedAssignmentUnits]);
  assert.doesNotMatch(sql, /'peer'|'revise'|kind='peer'|kind='revise'/, 'the retired peer and revision steps are gone from the course database draft');
});
