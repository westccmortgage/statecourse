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

## Second pass (2026-12-01): the open items above

All on embedded PostgreSQL (PGlite) and a DOM unless stated. Nothing applied to a hosted
database, no flag set, nothing deployed.

1. **Section checks and module quizzes** (`config/nmls/pe-course-checks.mjs`, generated answer
   keys in `database/drafts/pe-course-check-items.sql`, `pe_course_check_command` in the
   workbench draft, `public/statecourse/student/pe-course/checks.mjs`). Content: only the 100
   reviewed public formative items (PE01-PE08 practice banks, each with rationale and cited
   sources). No question was written for this. Per unit, items 1, 3, 5… are section checks and
   2, 4, 6… form the module quiz, so no quiz item repeats a check (52 checks, 48 quiz items;
   every unit has at least one check, every module quiz at least four items). The server grades;
   the page never has a key before the answer. A wrong check answer shows the explanation of
   the option chosen; the full rationale and sources appear after a correct answer. A unit
   completes only when all its checks are answered correctly. A module quiz opens when every unit
   of the module is complete, passes at 70 percent, shows only the score on a failed attempt and
   the rationales after a pass; retakes are allowed. PE01/PE02 items carry no unit in their source
   files: their placement is an editorial mapping by topic, marked for SME confirmation
   (`PE_FOUNDATIONS_UNIT_MAPPING_STATUS`).
2. **Final module** (`database/drafts/pe-final-assessment.sql`, `nmls-pe-final-service.mjs`,
   `student/pe-final/`). The 25 instructor-reviewed learning checks are removed (tables,
   operations, page form). Eligibility: 25 units complete, the five assignments with the assigned
   instructor's feedback, the eight module quizzes passed, both final cases recorded; each short
   count is its own hold. After a failed first attempt, each missed module's quiz must be passed
   again after the result before the second attempt. A learner's exam window ends no later than
   their track. The page lists the four requirements with counts.
3. **Video slot** (`config/nmls/pe-course-video.mjs`, `netlify/functions/_lib/nmls-pe-video.mjs`,
   `student/pe-course/video.mjs`). One slot per unit (screen `<unit>-intro` in the module's
   delivery) in the existing Course video release pipeline; the pipeline refuses a PE asset over
   300 seconds. A placed video is shown only with captions, a transcript and the key-point
   call-outs; call-outs stay empty until the reviewed scripts exist, so today every unit shows
   "not available yet" and carries on with the reading. Signing a Stream URL for a released PE
   video is not exercised by any test (no released PE video exists).
4. **Tracks** (`pe_course_learner_tracks`). 5, 10 or 14 days, set by the owner or an administrator
   with the purchase time; the learner starts it from the readiness page within 30 days of
   purchase; it ends at local midnight after its last day and never after the offering closes;
   immutable once started. Outside the track the course answers `pe_course_window_closed`. The
   roster window is now the offering period (up to 366 days).
5. **Retired texts**: the `peer` and `revision` prompts stay in the source file but are stripped
   from every unit sent to a page or export.
6. **Instructor notices** (`database/drafts/pe-course-instructor-notices.sql`, `notice-list` and
   `notice-seen` on `/api/admin/pe-question`, `student/pe-course/notices.mjs`). A learner question,
   a written assignment or a final case writes a notice for the assigned instructor in the same
   transaction, with no learner text in it. The instructor's course page shows "New for you".
   Not built: email or text delivery (channel and address are an owner decision).
7. **Browser scripts** `tests/browser/pe-course-local-browser.mjs` and `pe-final-local-browser.mjs`
   are rewritten for the new flow. **Not run**: they need native PostgreSQL and Chromium (the CI
   workflow `pe03-isolated-acceptance.yml`); this machine has neither. Only syntax is checked.
8. **Runbook** `docs/nmls-pe/deployment-runbook.md` (written, not run).

### Each rule broken once

`python3 scripts/pe-break-each-rule.py` applies one change per rule, runs the test for it and
restores the file. Every one of these made a test fail (run 2026-12-01):

| Rule | Broken by |
|------|-----------|
| Section checks gate unit completion | gate removed in SQL |
| Module quiz opens only after the module is complete | check removed in SQL |
| Quiz pass mark 70 percent | answer-key file set to 50 |
| Quiz rationales withheld on a failed attempt | service shows them always |
| Tracks are 5, 10 or 14 days | database accepts 7 |
| Start within 30 days of purchase | check removed |
| Track never past the offering | check removed |
| Course closes at the end of the track | check removed |
| Final: 8 module quizzes | 7 accepted |
| Final: only the assigned instructor's feedback counts | instructor filter removed |
| Final: 5 reviewed assignments | hold removed |
| Final: 2 final cases | hold removed |
| Final: remediation quiz passed after the result | time condition removed |
| Final: exam closes by the learner's track end | roster close used |
| Final: eligibility readback must carry its holds | service check removed |
| Video withheld over five minutes | limit raised to 3,600 s |
| Pipeline refuses a PE video over five minutes | limit raised to 3,600 s |
| Retired peer/revision texts not sent | stripping removed |
| Answer-key SQL in sync with the config | hand edit appended |
| Protected bank never under `dist/` | bank file copied into `dist/` |
| Notice written with the learner record | trigger condition disabled |

### Not verified

- No hosted database, Netlify setting or live page was touched; nothing here is shown to work
  in production.
- Real-browser runs of the two browser scripts (native PostgreSQL and Chromium needed).
- The native-PostgreSQL integration tests (`tests/integration/pe-*-native.test.mjs`) were edited
  for the new eligibility but not run here.
- Signed Stream playback of a released PE video.
- PE01/PE02 unit mapping of check items: editorial, pending SME confirmation.
- Planned minutes per unit: not validated by a timing study.
- `reviewedBy: 'automatic'` on the final cases means "no instructor review required"; the case
  response is recorded, not graded.

Still open (decisions, not engineering): who the delivery instructor is; how PE learners are
identified (proposal: NMLS ID plus ID photo checked by the instructor at the start); whether NMLS
accepts an avatar presenter for an instructor-led course; channel for notices outside the app.

## First-pass list (kept for history)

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
