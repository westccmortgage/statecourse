// Section checks and module quizzes for the 20-hour SAFE PE course (reading-first model,
// owner decision 2026-12-01).
//
// Content source: ONLY the reviewed public formative banks already used by free practice
// (config/pe-foundations-practice.mjs TOPIC_QUIZZES: PE01-PE08, 100 items, each with a
// rationale and cited sources). No question, answer or explanation is written here, and
// nothing is imported from the protected final bank (config/nmls/pe-final/), which never
// reaches a learner before an exam attempt.
//
// Split, per unit, in the bank's own item order: items 1, 3, 5... are the unit's section
// checks (one per reading section), items 2, 4, 6... go to the module quiz. So no quiz
// question is one the learner has already answered as a section check.
//
// PE03-PE08 items carry their unit in the reviewed source files. PE01 and PE02 items do not;
// their unit placement below is an editorial mapping by topic, recorded here for SME
// confirmation (it states nothing about the law, it only says where an item is asked).
import { createHash } from 'node:crypto';
import { TOPIC_QUIZZES } from '../pe-foundations-practice.mjs';
import { PE_COURSE_UNITS } from './pe-course-definition.mjs';
import PE03 from '../pe-public-practice/PE03.json' with { type: 'json' };
import PE04 from '../pe-public-practice/PE04.json' with { type: 'json' };
import PE05 from '../pe-public-practice/PE05.json' with { type: 'json' };
import PE06 from '../pe-public-practice/PE06.json' with { type: 'json' };
import PE07 from '../pe-public-practice/PE07.json' with { type: 'json' };
import PE08 from '../pe-public-practice/PE08.json' with { type: 'json' };

export const PE_FOUNDATIONS_UNIT_MAPPING = Object.freeze({
  'PEFP-Q-01-01': '1A', 'PEFP-Q-01-07': '1A',
  'PEFP-Q-01-03': '1B', 'PEFP-Q-01-04': '1B', 'PEFP-Q-01-05': '1B', 'PEFP-Q-01-08': '1B',
  'PEFP-Q-01-02': '1C', 'PEFP-Q-01-06': '1C',
  'PEFP-Q-02-01': '2A', 'PEFP-Q-02-02': '2A', 'PEFP-Q-02-03': '2A', 'PEFP-Q-02-06': '2A',
  'PEFP-Q-02-04': '2B', 'PEFP-Q-02-05': '2B',
  'PEFP-Q-02-07': '2C', 'PEFP-Q-02-08': '2C',
});
export const PE_FOUNDATIONS_UNIT_MAPPING_STATUS = 'editorial_mapping_pending_sme_confirmation';

export const PE_CHECK_RULES = Object.freeze({
  id: 'national-pe-oil-checks-v1',
  quizPassPercent: 70,
  choices: Object.freeze(['A', 'B', 'C', 'D']),
  source: 'reviewed public formative banks (TOPIC_QUIZZES PE01-PE08)',
});

const CHOICES = PE_CHECK_RULES.choices;
const reviewedUnit = new Map([PE03, PE04, PE05, PE06, PE07, PE08].flatMap(bank => bank.items.map(item => [item.id, item.unit_id])));
const canonical = v => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v;
const hash = v => createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const deepFreeze = v => { if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; };

function buildItems() {
  const items = [];
  for (const unit of PE_COURSE_UNITS) {
    const moduleKey = `module-${unit.module.slice(2)}`;
    const pool = (TOPIC_QUIZZES[moduleKey] || []).filter(item =>
      (PE_FOUNDATIONS_UNIT_MAPPING[item.id] || reviewedUnit.get(item.id)) === unit.unit);
    pool.forEach((item, index) => {
      if (!Array.isArray(item.choices) || item.choices.length !== 4 || !Number.isInteger(item.correctChoice) ||
          item.correctChoice < 0 || item.correctChoice > 3 || typeof item.prompt !== 'string' || !item.prompt.trim() ||
          typeof item.rationale !== 'string' || !item.rationale.trim() || !Array.isArray(item.sources))
        throw new Error(`pe_checks_item_invalid:${item.id}`);
      items.push({
        id: item.id, module: unit.module, unit: unit.unit,
        kind: index % 2 === 0 ? 'section' : 'quiz',
        position: Math.floor(index / 2) + 1,
        prompt: item.prompt,
        choices: item.choices.map((text, i) => ({ id: CHOICES[i], text })),
        correctChoice: CHOICES[item.correctChoice],
        choiceFeedback: Array.isArray(item.choiceFeedback) ? item.choiceFeedback.map((text, i) => ({ id: CHOICES[i], text })) : null,
        rationale: item.rationale,
        sources: item.sources.map(s => ({ url: s.url, reference: s.reference })),
      });
    });
  }
  return items;
}

const items = buildItems();
export const PE_COURSE_CHECK_ITEMS = deepFreeze(items);
export const PE_COURSE_CHECKS_DIGEST = hash({ rules: PE_CHECK_RULES, items });

export const sectionChecksFor = unitId => PE_COURSE_CHECK_ITEMS.filter(i => i.unit === unitId && i.kind === 'section');
export const quizItemsFor = moduleId => PE_COURSE_CHECK_ITEMS.filter(i => i.module === moduleId && i.kind === 'quiz');
export const quizRequiredCorrect = total => Math.ceil(total * PE_CHECK_RULES.quizPassPercent / 100);

// What a learner may see before answering: the question and its options only.
export const projectCheckItem = item => ({ id: item.id, module: item.module, unit: item.unit, kind: item.kind, position: item.position,
  prompt: item.prompt, choices: item.choices.map(c => ({ id: c.id, text: c.text })) });

// Feedback after a section-check answer: the explanation of the option chosen. The full
// rationale and sources appear once the learner has answered correctly.
export function sectionCheckFeedback(item, choice, correct) {
  const chosen = item.choiceFeedback?.find(c => c.id === choice)?.text || null;
  return correct ? { correct: true, feedback: chosen || item.rationale, rationale: item.rationale, sources: item.sources }
    : { correct: false, feedback: chosen || 'Not this option. Reread the section and try again.', rationale: null, sources: null };
}

export function validatePeCourseChecks(list = PE_COURSE_CHECK_ITEMS) {
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };
  check(list.length === 100, 'item_count');
  check(new Set(list.map(i => i.id)).size === list.length, 'duplicate_item');
  for (const unit of PE_COURSE_UNITS) check(list.some(i => i.unit === unit.unit && i.kind === 'section'), `unit_without_section_check:${unit.unit}`);
  for (const module of new Set(PE_COURSE_UNITS.map(u => u.module))) check(list.filter(i => i.module === module && i.kind === 'quiz').length >= 4, `module_quiz_too_small:${module}`);
  check(list.every(i => CHOICES.includes(i.correctChoice) && i.choices.length === 4), 'choices');
  check(list.every(i => !/^PE-FIN-/.test(i.id)), 'protected_final_item_used');
  check(Object.keys(PE_FOUNDATIONS_UNIT_MAPPING).every(id => list.some(i => i.id === id)), 'mapping_item_missing');
  return problems;
}

const problems = validatePeCourseChecks();
if (problems.length) throw new Error(`pe_course_checks_invalid:${problems.join(',')}`);
