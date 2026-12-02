# PE delivery: reading-first model and what the runtime still does differently (2026-12-01)

## Decided model
`config/nmls/pe-delivery-model.mjs` (`national-pe-oil-reading-first-v1`), outline in
`docs/nmls-pe/delivery-outline.md`. Per unit: intro video of at most five minutes, reading in
sections with a check after each, a case. Five units (3A, 4B, 5A, 6B, 7B) end in a short written
assignment reviewed by the instructor. Module quiz per module. Two final cases (8B, 8C) and the
25-question exam. Tracks of 5, 10 or 14 days, start within 30 days of purchase. No
learner-to-learner channel, no live sessions, "Ask your instructor" throughout.

## Runtime status after the first rework pass (2026-12-01)

Done, with tests on embedded PostgreSQL and a DOM:
- `pe_course_command`: the `peer` and `revise` operations are gone. `submit` and `feedback` exist
  only in the five assignment units. A unit is finished with `complete`, which needs the full
  planned study time and, in an assignment unit, the learner's submission and the assigned
  instructor's feedback. Stages: observe, initial-submission, awaiting-instructor,
  ready-to-complete, complete.
- A learner receives only their own records and the instructor's feedback on their own
  assignment. The service validator rejects any answer that carries another learner's record.
- Final-exam eligibility and learning checks now key on the `complete` record.
- Course page: no writing in units without an assignment, one "Mark unit complete" action, no
  target picker for learners.
- Each rule was broken once in the SQL to confirm a test fails: cross-learner visibility,
  completion without feedback, written work outside the assignment units.

Still open:
1. The final-exam module still has one instructor-reviewed learning check per unit (25 reviews
   per learner). The decided model has automatic section checks and module quizzes instead.
2. No section checks, module quizzes or video slot on the PE page yet.
3. Tracks: the roster carries one window; per-learner 5/10/14-day tracks and the 30-day start
   window are not modelled.
4. Unit data still carries the retired `peer` and `revision` prompt texts (not shown).
5. `tests/browser/pe-course-local-browser.mjs` and `pe-final-local-browser.mjs` are manual
   real-browser scripts written for the retired flow; rewrite before the live walk-through.
6. The older single-unit PE03 prototype (`pe03-*`) keeps its own retired flow and stays off.
