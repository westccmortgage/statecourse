// Prints the learner-facing outline of the reading-first PE delivery model as Markdown.
// Usage: node scripts/print-pe-delivery-outline.mjs > docs/nmls-pe/delivery-outline.md
import { PE_DELIVERY_RULES as R, PE_DELIVERY_UNITS as U, PE_DELIVERY_MODULES as M } from '../config/nmls/pe-delivery-model.mjs';
const label = { federal_law: 'Federal law', ethics: 'Ethics', nontraditional: 'Nontraditional', elective: 'Elective' };
const out = [];
out.push('# 20-hour SAFE PE: delivery outline (reading-first)', '',
  `Generated from \`config/nmls/pe-delivery-model.mjs\` (model \`${R.id}\`, decided ${R.decidedOn}). Do not edit by hand.`, '',
  'Status: design only. Not deployed, not approved by NMLS, minutes not validated by a timing study, no video recorded.', '',
  '## How a learner moves through the course', '',
  `- Starts within ${R.daysToStartAfterPurchase} days of purchase and picks a ${R.trackDays.join('-, ')}-day track. No track is longer than ${R.maxWindowDays} calendar days.`,
  '- Each unit: a short instructor intro video, then reading in sections with a check after each section, then a case.',
  `- Five units end in a short written assignment that the instructor reviews: ${R.instructorReviewedAssignmentUnits.join(', ')}.`,
  '- Each module ends with a module quiz.',
  `- The last module holds two final cases (${R.finalCaseUnits.join(', ')}), then the end-of-course exam: ${R.finalExam.questions} questions drawn from ${R.finalExam.bankSize}, ${R.finalExam.passingCorrect} correct to pass.`,
  '- "Ask your instructor" is available throughout. Learners do not see or contact each other. There are no live sessions.', '',
  `Planned time: ${R.plannedMinutes} minutes (20 hours at 50 minutes). Video: ${U.length} intros of at most ${R.maxVideoSegmentSeconds / 60} minutes, so at most ${U.length * R.maxVideoSegmentSeconds / 60} minutes in total.`, '');
for (const m of M) {
  out.push(`## ${m.module} · ${label[m.category]} · ${m.plannedMinutes} min`, '', '| Unit | Title | Video | Reading | Case | Checks | Total | Ends with |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |');
  for (const u of U.filter(x => x.module === m.module)) {
    const last = u.steps.at(-1);
    out.push(`| ${u.unit} | ${u.title} | ${u.minutes.introVideo} | ${u.minutes.reading} | ${u.minutes.caseWork} | ${u.minutes.checks} | ${u.plannedMinutes} | ${last.kind === 'written-assignment' ? 'Written assignment (instructor)' : last.kind === 'final-case' ? 'Final case' : 'Case activity'} |`);
  }
  out.push('', 'Module quiz.', '');
}
out.push('## Videos to record', '', 'One intro per unit, five minutes or less, with on-screen key points and cited sources.', '', '| # | Unit | Working title |', '| ---: | --- | --- |');
U.forEach((u, i) => out.push(`| ${i + 1} | ${u.unit} | ${u.title} |`));
out.push('');
process.stdout.write(out.join('\n'));
