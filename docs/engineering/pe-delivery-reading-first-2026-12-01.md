# PE delivery: reading-first model and what the runtime still does differently (2026-12-01)

## Decided model
`config/nmls/pe-delivery-model.mjs` (`national-pe-oil-reading-first-v1`), outline in
`docs/nmls-pe/delivery-outline.md`. Per unit: intro video of at most five minutes, reading in
sections with a check after each, a case. Five units (3A, 4B, 5A, 6B, 7B) end in a short written
assignment reviewed by the instructor. Module quiz per module. Two final cases (8B, 8C) and the
25-question exam. Tracks of 5, 10 or 14 days, start within 30 days of purchase. No
learner-to-learner channel, no live sessions, "Ask your instructor" throughout.

## What the runtime does today (inherited from PR 24) and must change
The model is data plus tests only. The running code still implements the retired design:

1. `database/drafts/pe-course-workbench.sql`, `pe_course_command`: every one of the 25 units
   requires submit, a peer response to another learner, instructor feedback that itself requires
   a peer response, and a revision. To change: remove the `peer` operation; `feedback` no longer
   requires a peer event; only the five assignment units accept `submit`/`feedback`; a unit
   without an assignment completes on observed time plus its checks; decide whether an
   instructor-requested revision stays as an optional step.
2. Learners can read other learners' submissions after submitting (evidence query). To remove.
3. Stage names and validators in `netlify/functions/_lib/nmls-pe-course-service.mjs` and the
   page `public/statecourse/student/pe-course/course.mjs` follow the old stages.
4. Final eligibility (`database/drafts/pe-final-assessment.sql`) counts revised units. To restate
   as: all units complete, five assignments reviewed, module quizzes passed.
5. There are no section checks or module quizzes in the PE runtime yet; the CE course engine has
   them. No video slot exists on the PE page.
6. Tracks: the roster carries one opens/closes window; per-learner 5/10/14-day tracks and the
   30-day start window are not modelled.
7. About 100 of the PE tests encode the peer flow and must be rewritten with the change, not
   deleted.

Order of work: 1 and 2 with their tests, then 3, then 5, then 4, then 6. Nothing is applied to a
hosted database and every PE flag stays off throughout.
