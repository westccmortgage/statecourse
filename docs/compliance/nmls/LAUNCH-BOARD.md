> October 19, 2026, Los Angeles: approved source reconciliation preserves the newer PR #26 Core transport and the published lesson-open coach guard on main. Paid Core calls remain OFF. Lint and actual entitlement restoration are verified; AK/TX citation/sponsorship findings passed four repeated source-reviewed samples on f770fad; broader coach quality and the separate Mortgage Reg B finding remain open. See `docs/audits/COACH-AK-TX-CORRECTION-2026-10-20.md`. See `docs/audits/COACH-CORE-PRESERVATION-2026-10-20.md`.

# NMLS Launch Board

## SAFE PE (20-hour, OIL): private runtime reconciled onto current main — December 1, 2026

**SOURCE INTEGRATED ON A BRANCH / NOT DEPLOYED / DISABLED / NONCREDIT.** Branch
`integration/pe-oil-20261201` merges PR 24 (`codex/pe03-private-cohort-acceptance-20261001`,
stacked on PR 23) into main as of `00fd768`. It carries the 25-unit teaching workbench
(initial submission, distinct peer response, assigned-instructor feedback, immutable learner
revision), the protected final (50 items, 25-question forms, 18/25), the OIL scheduled-delivery
policy (fourteen-day window, break and daily limits as draft provider choices), onboarding and
readiness (ROCS presentation/acceptance, identity evidence), and the staff roster-setup page.

Verified locally on the merged tree: `bash site/build.sh` passes; full `tests/*.test.mjs`
run shows 2,940 passing and the same 19 failing identities as main `00fd768` (none new).
The protected bank is not present under `dist/`.

Resolution choices: main keeps its current public site, navigation, staff-auth test, Stripe
runtime test, build smoke script, dependency manifest and Node setting. The public PE
free-practice page from PR 23 is deferred; its two generator/header tests are skipped with a
stated reason. The diff against main is additive (132 files, +23,022 −5).

Admin console read-back on production the same day: the program list contains only
`nmls-ce-2026-national-training`; the Course video pipeline holds one asset in total (a
California lesson, 0 of 13 release conditions) and no PE video.

Still open before any PE filing claim or learner access: the PE draft SQL files under
`database/drafts/` (workbench, check items, questions, instructor notices, final) are not
applied to the hosted database; `STATECOURSE_PE_COURSE_ENABLED`,
`STATECOURSE_PE_FINAL_ENABLED` and `STATECOURSE_PE03_COHORT_ENABLED` are unset; no ROCS V4
document is registered for the PE roster flow; no roster, named delivery instructor or schedule
exists; every table hard-codes credit, certificate and banking eligibility to false; the learner
page still carries development/noncredit wording; SME review (in progress), representative
timing, provider-policy adoption and NMLS course approval are unestablished.

### Identity and LMS requirements for OIL, read from the Functional Specification v17 on 2026-12-01

Source pages (NMLS Functional Specifications for All NMLS Approved Courses, version 17):
[Section 4 overview](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_OILreqs.html),
[4.1](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_oil_genCourseSetup.html),
[4.5](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_OILtechEvalFinalCourseApproval.html),
[4.6](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_OILspecialTech.html),
[4.7](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_OIL_ROCS.html),
[Section 1](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_genReqs.html),
[Section 5](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_OSS_genReq.html).
The pages were read through an automated page reader, not by a person; a human read of the
same pages should confirm before this is relied on in a filing.

- BioSig-ID: Section 5.6 states the requirement for OSS courses. Sections 1 and 4 (4.1-4.7) do
  not name BioSig-ID or biometric authentication. For OIL, 4.1 asks for user-ID/password login
  and a "personal identification requirement" without naming a method. Reading recorded here:
  BioSig-ID is not a stated OIL requirement; the provider must define and apply its own
  identification method. **VERIFY** with NMLS staff before filing; the provider's method is not
  yet chosen.
- ROCS V4 (4.7.1): click-through in the LMS at the start of each offering, agreement log kept
  five years. The PE runtime has presentation and acceptance records; no document is registered.
- Interaction design decision by the owner, 2026-12-01: no learner-to-learner channel and no live
  sessions. Basis recorded: the owner and two other licensees each completed a different approved
  20-hour course in 2026 that consisted of video and quizzes with no contact with other learners
  (owner's account; the course rooms have not been inspected by this project yet), and providers'
  public catalog pages describe 20-hour OIL courses as pre-recorded video with fixed 3 to 14 day
  tracks and instructor-graded assignments. The specification text (4.2, 4.4) still states
  instructor-to-student and student-to-student interaction, and the format policy names
  synchronous or asynchronous activities. **VERIFY** against an actual approved course room and,
  before filing, with NMLS staff.
- Reference course inspected 2026-12-01 (a completed learner account, shown by its holder's
  arrangement with the owner): Mortgage Educators "20 Hour Comprehensive Pre-Licensing Course
  #2161 (14-Day Track)" on the 360training LMS. The learner record shows first access 01/16/2026,
  completion 01/27/2026, 247 quizzes attempted, one final attempt, 18 h 39 min total time. The
  course content itself cannot be reopened after completion. The provider's public course pages
  describe: six chapters in sections of about five minutes, each followed by a short quiz or
  case study; a quiz at the end of each chapter; five short-response homework assignments graded
  by the instructor on business days; two final case studies; a 25-question end-of-course
  assessment; start allowed Tuesday to Friday in business hours; 14 days to finish. No
  learner-to-learner activity is described. This is the model the PE design follows.
  [Course page](https://mortgageeducators.com/component/virtuemart/nmls-20-hour-safe-comprehensive-pre-license-online-instructor-led-mortgage-license-training-test-prep-bundle-detail)
- "Ask your instructor": **SOURCE PRESENT / LOCAL PASS / NOT DEPLOYED.** Private written thread
  between one learner and the assigned instructor (`database/drafts/pe-course-questions.sql`,
  `/api/student/pe-question`, `/api/admin/pe-question`, section on the course page). A learner
  receives only their own thread; the instructor receives all threads; records are immutable and
  award no time or credit. Seven tests pass on embedded PostgreSQL and a DOM; removing the
  per-learner filter makes the privacy test fail. Instructor notices (2026-12-01, second pass):
  a question, written assignment or final case writes an in-app notice for the assigned
  instructor in the same transaction, without the learner's text
  (`database/drafts/pe-course-instructor-notices.sql`, "New for you" on the instructor course
  page). **LOCAL PASS / NOT DEPLOYED.** Email or text delivery is not built (owner decision on
  channel and address).
- Live text room (4.1 n): source kept but off the course page and behind a second switch,
  `STATECOURSE_PE_LIVE_ROOM_ENABLED`, because it lets learners read each other.
- Delivery model decided by the owner 2026-12-01: reading-first with one intro video of at most
  five minutes per unit (25 videos, at most 125 minutes; Functional Specification 4.3.5 limits a
  video segment to five minutes and sets no required share of video), a check after each reading
  section, a quiz per module, five instructor-reviewed written assignments (3A, 4B, 5A, 6B, 7B),
  two final cases, the 25-question exam, tracks of 5, 10 or 14 days. **SOURCE PRESENT / LOCAL PASS /
  RUNTIME FOLLOWS THE MODEL / NOT DEPLOYED.** `config/nmls/pe-delivery-model.mjs`,
  `docs/nmls-pe/delivery-outline.md`. Second pass 2026-12-01: automatic section checks and
  module quizzes from the 100 reviewed public practice items (no new question written; PE01/PE02
  unit placement pending SME confirmation); final eligibility is now 25 units, 5 reviewed
  assignments, 8 quizzes passed, 2 final cases (the 25 instructor-reviewed learning checks are
  removed); one video slot per unit through the Course video pipeline, capped at 300 seconds,
  shown only with captions, transcript and reviewed call-outs (none exist, so no unit shows a
  video yet); per-learner tracks with the 30-day start window, never past the offering; retired
  peer/revision texts no longer sent. 21 rules each shown to fail a test when broken
  (`scripts/pe-break-each-rule.py`). Not verified: real-browser runs (native PostgreSQL and
  Chromium needed; scripts rewritten, not run), native integration tests, signed playback of a
  released PE video. Deployment runbook written, not run: `docs/nmls-pe/deployment-runbook.md`.
  Status: `docs/engineering/pe-delivery-reading-first-2026-12-01.md`. No video is recorded. Planned
  minutes are not validated; text-first delivery makes the timing study the deciding evidence.
- 4.5: NMLS may require a technical evaluation during a live offering, after conditional
  approval and together with the 4.3.9 time study, using a student login and an instructor or
  administrative login.

## BioSig-ID launch verified live in the course — November 30, 2026

The real course BioSig-ID launch now reaches BSI's draw page end to end. A student's
own enrollment and the reviewer accounts both go through `/api/student/nmls/identity-check`,
which returns 200 with a redirect to `sandbox.verifyexpress.com` at checkpoint Begin.
Verified in a live owner session on production: status 200, redirect host
sandbox.verifyexpress.com, no error.

Two defects were fixed on StateCourse's side to get here (both deployed):
- `readBiosigCourse` supplied the course title and application id from the pinned course
  but not the hours, so when the `regulatory_course_versions` row was absent or carried no
  `required_hours`, every launch failed as `biosig_course_configuration_invalid`
  ("This course has been misconfigured"). It now falls back `required_hours` to the pinned
  8 hours. Commit on main.
- Student access: a newly created student account enters the real course (not only the
  provisioned reviewer accounts). `NMLS_COURSE_STUDENT_ACCESS=off` reverts to reviewers
  only.

The remaining blocker was on BSI's side: the sandbox rejected `d5` (course hours) for every
value with SSO_RESPONSE code 402. Diagnosed with a temporary owner-only probe (since
removed): BSI decrypted the request, validated other fields in order, and rejected only
`d5`; empty `d5` returned code 400. Ron confirmed on 2026-11-30 20:21 PT that a sandbox
setting was forcing the d5 validation error; he cleared it. Accepted range is 1-12 hours;
our `d5=8` (converted from the stored `8.00`) is within it. No change to StateCourse's
course record was needed. After his fix the live launch succeeds (above).

Still pending: the owner's recorded run from registration through the BioSig draw, for
BSI/NMLS (Rachel asked for the in-course instructions and the pre-launch screens before
issuing production credentials). The per-module and final checkpoints appear at 150/250/400
real minutes of study.

## Student access to the course — November 30, 2026 (deployed, signed-in run pending)

Merged to main as `6cbc5df` (pull request 34) and deployed to production on 2026-11-30
at the owner's instruction. Owner instruction of
2026-11-30: the course must work for any newly created student account, not only for the
provisioned reviewer accounts, so BSI and NMLS see an ordinary student's route.

- A student's own enrollment (`review_role` null) now takes the **closed (student)
  version** of the course at `/student/nmls-course/`: Rules of Conduct and BioSig-ID
  instructions before entry, BioSig-ID at `Begin`, `Middle#1`, `Middle#2`, `FinalExam`
  and on every return, timed lessons, module quizzes and the final examination.
  "Enter the course" opens it for a new account without any manual provisioning.
- **No database change.** The enrollment remains the non-credit `training` enrollment
  the database pins it to (`compliance_credit_eligible=false`, no purchase). No credit,
  certificate or NMLS report can be produced. The course page tells a student that
  application 109386 is under review and that no NMLS credit is reported yet.
- A student's check is sent to BSI under the **provider-marked identifier**
  (`StateCourse-NNN`), never under a number from the NMLS ID field. BSI repeated on
  2026-11-30 that real-looking NMLS IDs must not be used by accounts of this kind.
- Before the first verified check the BioSig-ID first-time enrollment instructions are
  shown **open inside the course**, directly above the launch button; at later checks
  they stay on the page, folded. BSI asked on 2026-11-30 to see the instructions in the
  course and what a student sees before each launch.
- `NMLS_COURSE_STUDENT_ACCESS=off` in Netlify returns the course to reviewer accounts
  only, without a code change. Reviewer behaviour is unchanged either way.

Not changed, and still open: free practice (`/student/nmls-training/`) still runs the
same enrollment without identity checks, so it is not yet a closed door for a credit
course; that must be settled before any credit enrollment is sold.

Verified: `bash site/build.sh` locally and Netlify's own build of the branch; 78 NMLS,
student and entry test files (1029 tests, 0 failures); after deploy, the production site
serves the new course script and the course, identity-check and callback endpoints
answer as before for an unauthenticated caller. **Not verified:** a signed-in production
run by a new student account from registration through the first BioSig-ID check. That
needs the owner's sign-in and BioSig-ID signature and is the next step.

## NMLS reviewer access and BioSig demonstration — November 30, 2026

The owner completed all eight BioSig demonstration checks on one account. The
second designated account is reserved for the instructor walkthrough. Accelerated
navigation is confined to those two verified email addresses. Review enrollments
use their assigned course. Open reviewers can inspect all 45 lessons directly.
Closed reviewers follow the timed course and accept the V4 Rules of Conduct
before their first BioSig check. The signed-in walkthrough by NMLS staff is pending.

Both student routes present the first-time enrollment instructions under the
rules. A separate checkbox records the guide revision, source URL and time for
that enrollment. The video is optional. The first-time acknowledgment applies
when starting Begin, including retries before the first successful check.
[BioSig-ID enrollment instructions](https://setup.biosig-id.com/portal/en/kb/articles/nmls-first-time-enrollment)

## School call email delivery verified — 2026-11-21

Owner requested all school assistant messages at `info@statecourse.com`, without
CRM routing. A separate signed callback, school-only event checks and a Netlify Forms
email route are published. The confirmed school inbox received the actual test
message at 10:52 Pacific; ElevenLabs recorded HTTP 200 and Forms accepted it.
The greeting and public number label now use Virtual assistant. Evidence is in
[the route record](../../student-portal/phone-email-routing.md). No course,
credit, payment, student Auth or BioSig control changed.

## School phone receptionist and contact publication — 2026-11-21

The school assistant on `775-373-6657` is assigned in ElevenLabs/Twilio;
the owner's real 97-second inbound call completed and the owner confirmed normal
operation. Five language/tool paths, message extraction and the free-practice
registration CTA passed text checks. All five greeting presets now introduce a
**virtual assistant**, retain recording/transcription disclosure, and avoid the
word AI in the greeting. The website shows `310-686-5053` as **Live line** and
`775-373-6657` as **Virtual assistant line**; both dial links were read back live.

The inherited shared CRM route was identified after three setup events were
delivered. Current school-only override `f19eeca2e9164a75ae03add71ee980d8` sends
transcript events to the signed school endpoint, with retries enabled. Two fresh
QA conversations produced HTTP 200 and actual inbox receipts; the second included
structured contacts and the exact inquiry. The disabled school profile remains a
rollback option. Other agents and the shared default were not modified. See
[prompt, routing and test evidence](../../student-portal/phone-receptionist.md).

Published runtime: commit `6fd353a483134106bc709968e1587cf9ec19e14f`, Netlify deploy
`6b01e912683df2378dacb616`, ready at 10:55:59 Pacific. Fourteen targeted tests and
five build privacy gates pass. The new webhook key was added only to production
Functions; existing credentials, SQL, student Auth, approvals, payments and BioSig
were not changed. Telephone audio in every language, SMS, live transfer and paid
promotion terms remain outside the verified/enabled scope.

## Course-entry publication observed — 2026-11-21

Production publication succeeded: revision `8e11c5287af7488f0bc124fbaf8886d5dc8096cc`,
Netlify deploy `6b01cb2c93d6b0a286fe2f1c`, published 2026-11-21 08:48:32 Pacific
at `https://statecourse.com` (site `b514a8f8-782b-448c-8881-a914ee42c69b`).
The GitHub source tree equals the validated local tree.

Observed in the production browser: the homepage's two destinations, three goal
cards in both verticals, Mortgage Renewal/CA navigation into signup with its
selection and BioSig sequence retained, and Real Estate Free Practice/CA signup
without renewal identity requirements. No account was submitted. The new learning
path endpoint responds `method_not_allowed` to GET; the BSI callback is inactive
(`Not Found`). Public payment configuration reports zero available non-QA credit
offers and successful training discovery. No payment or identity flag was changed.

A final navigation correction follows this first successful publication: Course
Finder in signup and sign-in now returns Mortgage visitors to Mortgage rather
than Real Estate, using their existing continuation context. Targeted interaction
and sign-in recovery tests cover this correction before its production build.

Unverified: complete email-confirmation/account creation, authenticated notification
and NMLS-ID persistence, actual practice enrollment, mobile/tablet layout, real BSI
round trips and ordinary credit-student admission. Direct command-line HTTP probes
received 403; the rendered browser routes above worked. This publication does not
close regulatory or commercial credit-launch gates. No production SQL or secrets
were applied; BSI activation still awaits the vendor secrets expected November 23.

## Course-entry publication authorized — 2026-11-21

The owner explicitly authorized publishing the prepared homepage, vertical entry,
registration/notification and Renewal/NMLS-ID changes to `https://statecourse.com`.
Publication starts from the verified production main revision
`ca139117e953b18a2bb6bdbc16e15761dc574a1e`, Netlify deploy
`6b0136d8a66d1152a407f684`, site `b514a8f8-782b-448c-8881-a914ee42c69b`.
The source changes are the reviewed `codex/course-entry-registration` work only.

No SQL, secrets, payment/credit enablement, BSI activation or environment values
are included in this publication. BioSig connection still awaits BSI's secrets
expected 2026-11-23. This section records authorization, not deployment success;
the following local-only sections describe prepublication verification. Production
deploy identity and public navigation/auth refusals must be checked after publish.

## Renewal registration and BioSig placement — 2026-11-21, local only

Owner direction: require the learner's NMLS ID for real Renewal/CE registration;
keep Free Practice separate. BSI secrets are expected Monday, 2026-11-23. None
was entered, fetched, printed or sent, and no production setting or SQL changed.

- The Mortgage Renewal signup page now explains: account confirmation, personal
  NMLS ID and available CE enrollment, Rules of Conduct, BioSig-ID, first lesson.
  The first BioSig step is within the course after ROC, not during free-account
  creation. Existing Middle, Resuming and FinalExam checks are retained.
- When a live, non-QA mortgage CE offer exists, the existing entry page requires
  saving the NMLS ID through the authenticated profile endpoint before showing
  its course-registration links. Checkout independently reads the authenticated
  learner's stored ID before writing payment attempts or calling Stripe. Client
  identifiers are not accepted as checkout authority. Saving a number is not
  verification that it belongs to the learner.
- Practice, availability notifications and account creation acquire no ID or
  BioSig prerequisite. A real-estate renewal does not acquire an NMLS requirement.
- **Activation remains incomplete.** The existing identity/course endpoints are
  reviewer-only. Adding BSI secrets does not itself admit ordinary credit students,
  supply course approval or enable CE commerce. Confirm migrations 030–033,
  callback configuration, BSI activation and checkpoint/return behavior under
  separate production authorization; regular credit-student admission and the
  NMLS CE commerce path still need explicit implementation/acceptance before launch.
- Verification: 149 targeted tests pass, plus 5 build privacy checks. One existing
  migration-031 PGlite test is skipped because PGlite is unavailable; no SQL is
  changed and no database acceptance is claimed. The actual signup page was
  inspected in the managed desktop preview: the renewal sequence is visible for
  Mortgage Renewal and absent for Free Practice. No account was submitted and
  no BSI/network identity check was performed. Mobile and live end-to-end behavior
  remain unverified.

Primary sources read 2026-11-21:
[BSI first-time enrollment](https://setup.biosig-id.com/portal/en/kb/articles/nmls-first-time-enrollment)
and [NMLS Functional Specifications 5.6](https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/pubs/nmlsEdFuncSpec/education/funcSpec/maps/topics/nmlsFS_OSS_IDAuth.html).

## Course entry and registration funnel — 2026-11-21, local only

Branch `codex/course-entry-registration`, based on main `ca139117`. Built locally;
not pushed, merged, deployed, or verified against production. No SQL or hosted
configuration changed. This does not close a regulatory or production launch gate.

- Homepage has two destinations: Real Estate and Mortgage / NMLS. The real-estate
  state finder is inside Real Estate. Each vertical presents Free Practice,
  Get Licensed, and Renew My License / CE before supplementary course details.
- State/vertical/goal survives signup, email-confirmation continuation and sign-in.
  A session-bound endpoint records the choice in existing `licensing_navigator_state`.
  Only an explicit Notify Me action records versioned availability-email consent.
  This change records notification requests; no availability mailing was sent or
  automatic mailing worker introduced.
- Public real-estate practice now directs anonymous visitors through signup.
  Mortgage practice uses existing governed, non-credit training enrollment, with
  no NMLS-ID prerequisite. Unknown service availability produces a retry message.
  Credit offers require matching state/goal and live, non-QA checkout eligibility;
  server approval, payment, identity and credit controls remain authoritative.
- Local verification: 190 targeted backend, interaction and regression tests pass,
  plus the 5 build privacy checks. The build scanned 656 files and found no private
  assessment leakage. Interaction tests use mocked Auth/database/enrollment transports.
- Desktop visual review subsequently **PASSED for the observed screens** through
  the supported managed preview: homepage with two destinations, both verticals
  with three goal cards, the state-selection form, and registration showing the
  selected Mortgage/CE/CA context. Screenshots were captured from the actual built
  pages. No form was submitted and no production service was contacted.
  Mobile/tablet layout, real confirmation email, authenticated enrollment and the
  separate automated browser suite remain unverified. The earlier direct Chromium
  launch and arbitrary-loopback attempts failed; the supported managed preview
  resolves only the desktop visual-review blocker.

Next: inspect mobile/tablet screens and execute authenticated acceptance in an
approved environment; obtain owner approval before production publication.

## BioSig-ID: BSI's answers to the eleven questions — 2026-11-21

Source: reply from BSI's Chief Technology Analyst, 2026-11-20 5:14 PM Pacific, read from
an owner-supplied screenshot of the email. Branch `claude/inspiring-lamport-wjsuvn`, not
deployed. Still switched off, still never connected. **This section supersedes the
"`uid` is unresolved" and `BIOSIG_UID_MODE` statements in the section below.**

| # | Question | BSI's answer | Effect here |
| --- | --- | --- | --- |
| 1 | `uid` | A real licensee is identified by their NMLS ID, a plain number. Test accounts must never use an identifier that could be a real ID, so they carry a prefix; alternatively the provider ID as a numeric prefix (`1405133000000001`). Use the same approach on sandbox. | Built: licensee -> NMLS ID; test account -> `StateCourse-001`, or `1405133000000001` with `BIOSIG_TEST_UID_FORMAT=provider_numeric`. `BIOSIG_UID_MODE` is removed. |
| 2 | Reviewer accounts' `uid` | "NMLS will tell you, we don't control that." | **Open, with NMLS (SRR).** Until NMLS names them, reviewer accounts are treated as test accounts. Set `BIOSIG_REVIEWER_UIDS` when NMLS answers. |
| 3 | `d2` | Any value works on sandbox; what matters is that we control it and it is valid for production. | `d2=109386` kept until NMLS assigns a course number. |
| 4 | Checkpoint spacing; `Resuming` | Spacing "sounds about right", a rough indicator only. `Resuming` after logout or time-out. A return at a point that also needs Middle or FinalExam may be one combined stop, e.g. `Resuming-FinalExam`. Begin is always Begin. | Spacing unchanged (after modules 3 and 5 of 8). Combined names built; needs `database/033_nmls_identity_combined_checkpoints.sql` (**not applied**). |
| 5 | Custom argument returned in callback | Confirmed, as documented. | No change. Whether the callback carries `ts` was not answered; it is checked when present. |
| 6 | One callback address for sandbox and production | Yes; the interfaces are separate and may point to the same address. | `https://statecourse.com/api/biosig/callback` for both. |
| 7 | `SSOInbound.aspx` vs `ssoinbound.aspx` | The server is case-insensitive. | Either works. |
| 8 | Key size | 128 confirmed; larger sizes planned with a TLS 1.3 upgrade next year. | No change. |
| 9 | Test vector | None available; the interface account does not exist yet. The NodeJS sample is fully functional. BSI asks for logging on our side and can supply detailed logs from theirs. | One diagnostic line per check started and per callback: outcome, checkpoint and our check ID. Never arguments, identifiers, email or key material. |
| 10 | Callback source | Addresses are static today but not guaranteed. Staging is `sandbox.verifyexpress.com`, production `verifyexpress.com`. | Allow both through Cloudflare; do not rely on one fixed IP. |
| 11 | Secrets before the meeting | No. | Shared code, key, salt and vector arrive at the meeting of 2026-11-23. Nothing can be tested against BSI before then. |

**Open after this reply:** question 2 goes to NMLS, not BSI. Production launch address
was not stated explicitly (the host is `verifyexpress.com`). No test vector exists, so the
first real proof is the live connection test at the meeting.

**Switch-on steps, current:** apply migrations 031, 032 and 033; set the BSI values and
`BIOSIG_PARTNER` (or `BIOSIG_INBOUND_URL`) in Netlify; register the callback address with
BSI; allow BSI's hosts through Cloudflare; set `NMLS_CREDIT_CHECKPOINTS=biosig`; redeploy.

## BioSig-ID: BSI's first answers applied — 2026-11-21

Branch `claude/inspiring-lamport-wjsuvn`, not deployed. Still switched off, still never
connected. From the owner's updated build specification, which reports an email from
BSI's analyst of 2026-11-20 (not read here):

- BSI has issued the System ID, the Customer ID and the sandbox launch address. They are
  deliberately not written in this repository; they are in the owner's specification and
  go into Netlify with the rest. The four secrets (shared code, pass phrase, salt,
  vector) are to be handed over during the meeting of 2026-11-23, when BSI also
  activates the interface account.
- **Address.** The partner path has two segments, which the first build would have
  rejected; `BIOSIG_PARTNER` now accepts `a/b`. BSI wrote the launch file name in lower
  case while its sample uses `SSOInbound.aspx`; set `BIOSIG_INBOUND_URL` to the exact
  address BSI gave to use it as written. It is accepted only over https on BSI's own
  domain.
- **`uid` is unresolved.** The NMLS interface specification says it is the student's own
  NMLS ID. BSI's analyst says production identifiers must be provider-prefixed
  (`StateCourse-001`). Both are built; `BIOSIG_UID_MODE` chooses (`provider_prefixed` or
  `nmls_id`). Sandbox defaults to `provider_prefixed` as BSI recommended. **Production has
  no default** and stays unavailable until the confirmed convention is set. Prefixed
  numbers come from `database/032_nmls_biosig_identifiers.sql` (**not applied**): one
  per student, assigned once, never changed or reused.
- **Callback address filtering.** BSI says its callback IP is not guaranteed static, so
  do not pin one address in Cloudflare long-term. A blocked callback shows up as a check
  that stays pending and expires after 20 minutes; nothing alerts on that yet.

To ask BSI on 2026-11-23: the `uid` convention for this NMLS course and for the reviewer
accounts; `d2=109386` until a course number exists; Middle checkpoint spacing; key size;
a test vector; the production launch address and callback source; whether the callback
returns our `statecourse_ref` argument and carries `ts`.

The switch-on steps in the section below now also include applying migration 032 (when
`provider_prefixed` is used) and setting `BIOSIG_UID_MODE`.

## BioSig-ID interface built, switched off, not connected — 2026-11-20

Branch `claude/inspiring-lamport-wjsuvn`. **Not deployed. No BSI value exists anywhere. No
request has been sent to BSI. Gate 3 is not closed.** Built ahead of the BSI meeting of
2026-11-23 at the owner's instruction, from BSI's NodeJS sample (`custom.code.zip`,
`Samples/NodeJS/`) and the owner's build specification of 2026-11-20. Earlier instruction
recorded on this board: per CSBS, no BioSig calls before that meeting and BSI's keys. That
still holds in effect: the code cannot build a request without all seven BSI values, and
it is off unless `NMLS_CREDIT_CHECKPOINTS=biosig`.

**What exists.**

| Piece | Where | Note |
| --- | --- | --- |
| BSI's helper, unchanged | `netlify/functions/_lib/biosig/interface-helper.mjs` | Class body identical to BSI's file; key is SHA-1 twice over pass+salt, 16 bytes. Output pinned against BSI's original. Do not modify. |
| Configuration | `config/nmls/biosig.mjs` | Environment only. Unavailable if any value is missing, left as a placeholder, or malformed. |
| Launch request | `netlify/functions/_lib/biosig/sso.mjs` | Argument string -> AES -> URL-encode -> `SSOInbound.aspx?args=`. No Base64 before encryption. NMLS fields `ls as d1 d2 d3 d4 d5` appended after `uid`. |
| Start a check | `POST /api/student/nmls/identity-check` | Closed reviewer enrollments only. Server chooses the checkpoint. |
| BSI callback | `GET/POST /api/biosig/callback` | Returns 404 while off. The only place a check is marked passed. Replies with `SSO_RESPONSE` XML. |
| Enforcement | `netlify/functions/_lib/biosig/checkpoints.mjs`, course endpoint | The course will not continue past a checkpoint without a check BSI verified; each verified check is used once. |
| Table | `database/031_nmls_identity_challenges.sql` | **Not applied.** Required before switching on. |

**Checkpoints (`d3`).** `Begin` before the first lesson; `Middle#1` after module F03
(3 of 8); `Middle#2` after module E02 (5 of 8); `FinalExam` at entry to each final
examination form; `Resuming` on every later return to study. The build specification
suggests Middle#2 near module 6 of 8; it is at 5 of 8 (250 of 400 minutes) as built.
Confirm the spacing with BSI and change `config/nmls/credit-review.mjs` if needed.

**To switch on, after BSI supplies the values (each step is a production change needing
the owner's approval):**

1. Apply `database/031_nmls_identity_challenges.sql` in the Supabase SQL editor.
2. Set in Netlify, values from BSI only: `BIOSIG_SYSTEM_ID`, `BIOSIG_CUSTOMER_ID`,
   `BIOSIG_SHARED_CODE`, `BIOSIG_PASS`, `BIOSIG_SALT`, `BIOSIG_VECTOR` (16 characters),
   `BIOSIG_PARTNER`. Optional: `BIOSIG_KEY_SIZE` (only 128 works), `BIOSIG_ENVIRONMENT`
   (`sandbox` default, or `production`), `BIOSIG_REVIEWER_UIDS`
   (`student-uuid=reviewer,student-uuid=reviewer2`).
3. Give BSI the callback address `https://statecourse.com/api/biosig/callback`.
4. Allow BSI's callback server through Cloudflare (the specification names `23.100.25.17`;
   confirm it is current).
5. Set `NMLS_CREDIT_CHECKPOINTS=biosig` and redeploy.
6. Compare our encryption with BSI's test vector before any student check.

**Not verified, and not verifiable before BSI's values exist:** any exchange with BSI;
the sandbox and production addresses; that BSI returns our `statecourse_ref` argument in
its callback (its README says prefixed custom arguments are returned unchanged; the
callback is refused without it); whether BSI's callback carries `ts`; that reviewer
identifiers `reviewer` / `reviewer2` and `d2=109386` are accepted; the callback IP; TLS
negotiation; Cloudflare behaviour.

**Known gaps.** The Rules of Conduct step is still a placeholder: the official text is
not in the repository, so `Begin` is not preceded by a real acceptance. A student already
inside a final examination who leaves and returns is not re-checked before submitting.
`Resuming` is sent as plain `Resuming`, without the optional context suffix. BSI's sample
reads the XML with `fast-xml-parser`; this build reads the four elements directly to
avoid a new dependency.

## Free training separated; reviewers' credit version built — 2026-11-20

Branch `claude/inspiring-lamport-wjsuvn`. Not deployed. No database change, no production
setting changed, no reviewer account provisioned.

**Portal fix of 2026-11-19 is live.** PR #28 was merged and the owner reports the student
portal working. That report is the evidence; the production site was not reachable from
the work session.

**Free training has its own section.** My StateCourse (`/student/`) now lists credit
courses, purchases, progress and certificates only. Free training, including the national
mortgage training, is at `/student/free-training/`, labelled "Free practice, no licensing
credit", and linked from `/free-practice/` and `/mortgage/`. The split is made by the
server from `enrollment_origin`; every enrollment is placed in exactly one section and no
enrollment or progress row is written, moved or reset by it.

**Credit version for NMLS reviewers (application 109386).** `/student/nmls-course/` and
`/api/student/nmls/course` present the same pinned course as "8 Hour SAFE Comprehensive:
2026 Mortgage Continuing Education", without free-training labels, inside My StateCourse.
Access is limited to enrollments the owner provisions with a reviewer role: one open
version (`regulator_reviewer`, read-only, free navigation) and two closed versions
(`student_reviewer`, the student experience). The endpoint refuses any other enrollment
at its first database read. `database/manual/nmls-review-accounts.sql` now takes one open
and two closed reviewer emails; **it has not been run**, so no reviewer can see this
version until the owner provisions the three accounts.

The credit version changes labels and adds checkpoint structure only. It cannot issue
credit, a certificate or a report, `courseApprovalId` stays null, payments stay disabled,
and public pages still say the course is not approved NMLS continuing education.

**Checkpoints are placeholders, off by default (Gates 3 and 4 not closed).** The sequence
is Rules of Conduct, BioSig-ID `Begin`, `Middle#1` (after module F03), `Middle#2` (after
module E02), `FinalExam`, and `Resuming` on return. They appear only when the Netlify
variable `NMLS_CREDIT_CHECKPOINTS` is exactly `placeholder`; there is no value that turns
on real verification. Each placeholder states that nothing is verified or recorded. No
BioSig-ID call, key, endpoint or SOAP client exists in the repository, per the CSBS
instruction to wait for the BSI meeting of 2026-11-23 and BSI's keys. The Rules of Conduct
text is not loaded: the genuine ROCS original is still not retained. `Middle#2` is added
at the owner's instruction; BioSig's own list of 2026-11-18 named `Middle#1` only, so
confirm the second middle checkpoint with BSI.

**Open against SRR's access requirement:** provisioning the three reviewer accounts;
BioSig-ID and Rules of Conduct (placeholders only); human review and duration validation.

## Course application 109386 opened; student portal defect found — 2026-11-19

**Submission status changed.** The owner initiated a course application in the NMLS
Education Management System. Read from owner-supplied screenshots on 2026-11-19, not
independently retrieved:

| Field | Value |
| --- | --- |
| Application ID | 109386 (type New) |
| Course name | 8 Hour SAFE Comprehensive: 2026 Mortgage Continuing Education |
| Category / method | CE Comprehensive / Online Self-Study, 8 requested hours |
| Course number | TBD — none assigned |
| Course status / application status | Pending / Awaiting Documents |
| Basecamp milestone | Application Materials Due (#109386), calendar date 2026-11-24 |

The SRR notice of 2026-11-19 (Jessica Esquina) asks for all course materials and the
application form in Basecamp **within 2 business days**, then a message to SRR Staff to
start review. For online courses it requires that the course be loaded in the LMS and
that SRR can reach **two student versions and one open version**; it states the
application is denied without review if they cannot access the course.

**This is an open application, not approval.** No NMLS course number exists,
`courseApprovalId` stays null, and enrollment, payment, credit, certificate and reporting
controls are unchanged. Gate 6 moves from not submitted to application open, documents
outstanding.

**Defect that blocks reviewer access.** The admin console reported "The training delivery
engine has not passed its current database definition check", and the student portal
would not open the course. Cause, established from the repository: commit `bc6bad5`
(2026-11-17) put the provider ID into the training-definition manifest
(`config/nmls-training-definition.mjs`). The delivery engine opens only when that
manifest is identical to the immutable row migration 025 stored on 2026-09-13, where
`providerApprovalId` is null, so every readiness check has failed since that deploy.
The existing tests mocked the database with the code's own value and could not see it.

Repair on branch `claude/inspiring-lamport-wjsuvn`: the manifest's two approval fields
are pinned back to the stored values (provider approval stays recorded in
`config/nmls-course-identity.mjs` and in the readiness report), and a new test compares
the authored definition with the row inside `database/025_nmls_free_training.sql`. That
test was shown to fail with the defect present. No database change is needed or made.
**Not verified in production:** the production database was not reachable from the
repair session, so the stored row was not read back, and the fix is not deployed. The
portal must be opened with a real student login after deploy before SRR is told the
course is accessible.

**Still open against the SRR access requirement, none of it changed here:** the two
student accounts and one open version for SRR are not provisioned; BioSig-ID (Gate 3)
and the Rules of Conduct presentation (Gate 4) are not built, while the submitted
syllabus describes both as part of the course; human review and duration validation
(Gate 5) are not recorded.

**Review copy of the content.** `scripts/export-nmls-course-content.mjs` builds the
complete course content (45 lessons, 123 lesson-check and quiz questions, 50-question
final bank, answer keys) from the pinned source into git-ignored `.local-export/nmls/`.
It contains answer keys and must not be placed in `public/` or `dist/`.

## BioSig-ID interface requirements — 2026-11-18

Received from Ron Kerkenaar, Chief Technology Analyst, Biometric Signature ID
(ron.kerkenaar@biosig-id.com), in thread "StateCourse LLC — NMLS BioSig-ID Integration /
Provider Application 90788", with Rachel Lane. Vendor-supplied, not independently tested.

**Transport.** A **SOAP XML** interface reached over a **public HTTPS endpoint**. BioSig
supplies NodeJS interface code inside a custom-code ZIP referenced in **the API
documentation NMLS provides** — that documentation sits behind the NMLS provider login
and has not been read. The sample code is generic and must still be made to satisfy NMLS
requirements, the vendor naming **Resuming** as the hard part. BioSig will supply an
NMLS-compliant development endpoint **at the intro meeting**; that meeting is therefore
the gate on all integration work.

**Environments.** BioSig connects `statecourse.com` to **BioSig's own staging sandbox**.
No StateCourse staging environment is required, which leaves the no-staging policy intact.
A localhost target would need a public HTTPS tunnel; none is planned.

**Checkpoints.** A `d3` parameter names the point in the course: `Enrollment`, `Begin`,
`Middle#1`, `Resuming`, `FinalExam`. Per BioSig's published NMLS enrolment article, the
first authentication occurs **after the Rules of Conduct and immediately before the course
starts** — so Gate 4 (ROC) is a prerequisite of this gate, not a parallel track. Student
credential is a four-character pattern drawn with mouse, stylus, touchpad or touchscreen,
enrolled by drawing it three times and validating once.

**Acceptance.** A review meeting after development verifies eight items: first-time
enrolment UX and whether enrolment is a separate course (`d3=Enrollment`) or precedes
`d3=Begin`; flow and parameter values at `Begin` and `FinalExam` on a one-hour course;
`Middle#1` on longer courses; `Resuming` across a new LMS session after browser close or
sign-out; SOAP XML error handling that tells the student to contact support and logs
enough to diagnose; refusal of access on failed validation **with retry allowed**; a way
for the student to correct a mistyped NMLS agent ID held on their profile; and routing all
support to the **NMLS help desk** — BioSig is explicit that students must not contact BSI.

**Repository gap, read 2026-11-18.** No NMLS agent-ID field exists anywhere in the
functions, database or student pages. No `d3` checkpoint model exists. No SOAP client
exists: every integration in this codebase is REST over `fetch`, so SOAP is a new
transport here. Nothing in this paragraph is a defect; it is the scope of the work.

No gate closed, and no enrollment, payment, completion, certificate or credit control
changed.

## Provider approval — 2026-11-17 (supersedes the 2026-10-19 owner update below)

State Regulatory Registry LLC has **approved StateCourse LLC as an NMLS course provider**.

| Field | Value |
| --- | --- |
| Provider Organization Name | StateCourse LLC |
| NMLS Course Provider ID | 1405133 |
| Approval Date | 2026-11-17 |
| Renewal Date | 2028-11-01 |

**This is provider approval, not course approval.** The approval notice itself heads its
next section "Submitting Courses for NMLS Approval" and directs the provider to the
*User Guide: NMLS Course Approval Application Process* and the *NMLS Functional
Specifications for All NMLS Approved Courses* before any course is submitted. It is not
approval of `nmls-ce-2026-comprehensive-8`, no StateCourse course carries an NMLS course
number, and nothing here authorizes NMLS credit, opens enrollment or payments, or permits
describing any course as NMLS-approved. Gate 6 is now the binding gate and Gate 14
remains **BLOCKED**.

Evidence is two owner-supplied notices, both read on 2026-11-17: the State Regulatory
Registry LLC approval notice addressed to Anatoliy Kanevsky carrying the ID, approval and
renewal dates, and a separate confirmation from **Paula Lindsay, Senior Program Manager,
Mortgage Education Compliance, Conference of State Bank Supervisors** (plindsay@csbs.org),
copied to Anatoliy Kanevsky and Jessica Esquina, which directs the provider to the NMLS
Approved Course Provider Resource Center for the governing policies and procedures. SRR
operates NMLS under CSBS, so the two are corroborating rather than independent regulators.
Independent confirmation against the NMLS Approved Course Provider List is **not yet
possible**: that list is refreshed monthly, so an approval issued on the approval date
cannot appear in it yet, and its absence today neither confirms nor contradicts the
notices. Retain both original emails and confirm the listing at the next monthly refresh.
The 2028-11-01 renewal is a hard date and is otherwise untracked.

**Number discipline.** 1405133 is the NMLS Course Provider ID, from the SRR notice.
**90788 is BioSig-ID's own Integration / Provider Application number**, taken from that
vendor's subject line; neither NMLS notice states an NMLS application number. Do not
present 90788 as an NMLS application.

BioSig-ID asked for the LMS programming language, production URI, optional staging URI,
technical contact, company email, provider name and provider ID before scheduling
onboarding. Repository-derived answers: Node.js/JavaScript (ESM) serverless functions
with a generated HTML/CSS/JavaScript frontend and PostgreSQL, integrated over REST, not
SCORM or LTI; `https://statecourse.com`; no staging environment exists or is requested;
Anatoliy Kanevsky. BioSig onboarding, ROCS, human review and duration acceptance, course
submission and course approval all remain launch blockers.

No course was submitted, no enrollment, payment, completion, certificate or credit
control changed, and no public page was changed by this board update.

## Production AI pilot verification — October 19, 2026 (Los Angeles)

Production coach pilot is enabled on code `bf0433a4d7cc1fafa2f370fc43ced76142fcf36c` (ready deploy `6ad6e8e5ebf75c110bf19d98`). Real OpenAI and current Gemini 3.5 Flash-Lite answers were observed in Real Estate and authenticated Mortgage, with matching lesson excerpts, named consent, refusal samples and desktop/mobile inspection. Lesson change, pause and sign-out cleared generated answers; revisit after sign-out rejected the private session. OpenAI/gpt-4.1-mini is restored as default. Service-only RLS configuration preserves the shared $1/day cap without extra Lambda variables; existing provider keys are unchanged. Production ledger:11 complete,2 failed, $0.095761 conservatively reserved.44 targeted tests and the production build pass; lint unavailable (eslint absent). Authenticated protected build.json now independently confirms bf0433a / main / production, builtAt2026-10-20T04:07:15Z, after owner reauthentication at approximately21:26 Los Angeles. Actual enrollment revocation and portfolio-wide semantic/learning quality remain unverified. No knowledge-check answer graded, unit completed, payment or regulatory-credit/approval control changed; Mortgage remains 0/45 units, 0/8 practices. This is functional non-credit pilot evidence, not regulatory launch approval.

## Historical deployment snapshot — before coach activation

The expected commit `bd8319ec758b0f6e08aaf178704064984954d833` is Netlify's published production revision and now matches authenticated `build.json` readback. The existing Mortgage enrollment was exercised at desktop/mobile sizes: named consent is required, actual requests display unavailable, and pausing removes the coach. No answers were submitted and counts remained 0/45 units, 0/8 module practices; ordinary non-credit session/activity bookkeeping occurred. Mortgage coaching acceptance remains **BLOCKED**: runtime coach disabled, required coach settings absent, production durable admission unverified, and no live provider response/citation/refusal or generated-answer logout evidence. Anonymous and cross-origin coach requests returned 401 and 403 respectively. [Production verification](../../audits/PRODUCTION-DEPLOYMENT-2026-10-20.md). No NMLS approval, payment, regulated progress or credit control changed; this board update is local only.

## Historical local implementation snapshot — October 19, 2026

Local implementation now covers 284 Real Estate lessons across 30 catalog courses and 45 authenticated national Mortgage teaching units, with shared OpenAI/Gemini adapters and versioned lesson chunks. Student reading surfaces are connected; assessment and regulator-review boundaries are retained. Local HTTP/SQL/DOM/browser evidence is documented in [AI coverage](../../audits/AI-COVERAGE-2026-10-19.md). Provider authentication, live model quality, production migration/deployment and student production E2E remain unverified. No approval, credit, commerce or launch enablement flag changed.

Texas Law of Agency shared routing/player dependency drift was reviewed and recorded in video freeze v16 and content freeze v20. Stream regression checks and freeze validators pass; Texas submission/operational acceptance remains NO-GO. Georgia and Washington source readings remain stale and their gates stay closed.

## Owner update — 2026-10-19 (supersedes initial-access/submission assumptions below)

The owner confirms the **NMLS package has been submitted and is under review**, separately from California DRE. Record **OWNER-REPORTED SUBMITTED / UNDER REVIEW**. Exact provider/course application scope, date, IDs and receipt were not supplied. Do not continue to describe initial account access as the only progress, and do not infer provider or course approval. Remaining acceptance gates require current evidence; older statements below are historical, not live observations.

See the [current portfolio audit](../../audits/STATECOURSE-AUDIT-2026-10-19.md). No NMLS runtime, migration, credit, course version, payment or approval flag changed.

Last verified: 2026-09-19. Launch target: October 2026. Baseline: [CURRENT-STATE.md](CURRENT-STATE.md).

The initial NMLS account/access request was submitted approximately 24 hours before this board was created. NMLS advised that temporary login/password information may take approximately 48 hours. Account access is therefore **WAITING EXTERNAL**, not missing. This request is **not** provider approval and **not** course approval.

Status key: **VERIFIED** = narrowly verified evidence; **BUILT** = repository implementation exists; **PARTIAL** = some evidence exists; **WAITING EXTERNAL** = dependent on an outside party; **MISSING** = required evidence or implementation absent; **BLOCKED** = launch cannot pass.

| Gate | Status | Already built | Verified | Missing | External dependency | Evidence | Next action | Launch blocking | Last verified |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1. NMLS account/access | **CLOSED** | Provider account in NMLS | Issuance of provider ID 1405133 presupposes account access | Retain the approval artifact in controlled records | None | SRR approval notice and CSBS confirmation, 2026-11-17 (owner-supplied) | None; superseded by Gate 2 | No | 2026-11-17 |
| 2. Provider application package | **APPROVED — OWNER-SUPPLIED EVIDENCE** | Submitted provider application | SRR notice: StateCourse LLC, NMLS Course Provider ID 1405133, approved 2026-11-17, renewal 2028-11-01 | Independent read-back from the NMLS Approved Course Provider List; archived original decision artifact | NMLS public list, refreshed monthly | SRR approval notice and CSBS confirmation (P. Lindsay), both 2026-11-17 | Retain both original emails; confirm the public listing at the next monthly refresh; calendar the 2028-11-01 renewal; do not treat this as course approval | No | 2026-11-17 |
| 3. BioSig access and integration | **INTERFACE BUILT FROM BSI SAMPLE / SWITCHED OFF / NEVER CONNECTED — no BSI values, table not applied (2026-11-20)** | Identity and session-control concepts; authenticated actor binding | Local actor-binding tests only; vendor requirements recorded above, none tested | Intro meeting, NMLS-compliant development endpoint, sandbox credentials, SOAP client, the five `d3` checkpoints, agent-ID profile field, error/retry and support routing, acceptance evidence | BioSig-ID (application 90788); NMLS API documentation behind the provider login | BioSig email 2026-11-17 and published enrolment article; repository read 2026-11-18 | Book the intro meeting — it is what releases the development endpoint. Download the NMLS API documentation and its custom-code ZIP. Build ROC first, since enrolment follows it | **YES** | 2026-11-18 |
| 4. ROCS / learner agreement | **PARTIAL / MISSING** | Session-policy contract and receipt-bound agreement model | Retained evidence checks identify unresolved originals | Genuine current ROCS/FAQ originals, complete presentation, affirmative consent, per-course retained agreement/export | NMLS source availability and accountable review | CURRENT-STATE §2 | Acquire official originals; finalize presentation, consent, retention, and export design | **YES** | 2026-09-19 |
| 5. Course content / human review / duration validation | **BUILT / MISSING ACCEPTANCE** | 8 modules, 45 lessons, assessment banks, 400 provisional minutes, traceability | Structure/content-loader tests; audit totals | Human SME/item signoff and representative learner duration study | Qualified reviewers and test learners | CURRENT-STATE §§3–5, 7, 21 | Assign reviewers; execute documented content, item, legal, and duration acceptance | **YES** | 2026-09-19 |
| 6. Course submission and approval | **APPLICATION 109386 OPEN — AWAITING DOCUMENTS / NOT APPROVED — BINDING GATE** (see 2026-11-19 section) | Draft course portfolio and planning records | Null course IDs and closed enrollment verified; the provider ID is no longer null | Final approved version, submission receipt, NMLS course number, approval decision | Gates 3–5; NMLS course review | CURRENT-STATE §§3, 20–22; SRR approval notice and CSBS confirmation, 2026-11-17 | Work from the NMLS Approved Course Provider Resource Center, the User Guide and the NMLS Functional Specifications; Paula Lindsay (CSBS) is the named provider contact for questions, including whether BioSig integration must precede submission; then prepare one course. Owner approves submission separately | **YES** | 2026-11-17 |
| 7. Regulated LMS delivery compliance | **PARTIAL / MISSING** | Free non-credit learner path; private CE-policy engines; timing/progression controls | Narrow local unit/service tests | Integrated approved-course browser flow, eligibility/history checks, genuine identity/ROCS, production acceptance | Gates 3–6 | CURRENT-STATE §§5–9, 19 | Build regulated path only after IDs/policies exist; keep free training separate | **YES** | 2026-09-19 |
| 8. Student NMLS ID / identity handling | **BUILT / NOT DEPLOYED** | Agent-ID intake, format check, student-editable correction, append-only change log, transactional write behind the service role | 19 unit tests including refusals, proven to fail when the digit check is removed; browser render exercising a typo and a correction | Migration 030 applied to production, real end-to-end run, BioSig binding, NMLS-authoritative format rule, exception handling | Gate 3; owner approval to apply the migration | `config/nmls/student-identifier.mjs`, `database/030_student_nmls_identity.sql`, `tests/student-nmls-identity.test.mjs` | Obtain approval and apply migration 030, then verify against the deployed site. The 12-digit bound is provisional until the NMLS specifications are read | **YES** | 2026-11-18 |
| 9. Assessment / completion authority | **BUILT / MISSING AUTHORITY** | Formative/final/remediation engines and private policy chain | Local assessment tests | Authorized regulatory completion decision, terminal-failure adjudication, approved rules and deployed persistence evidence | Course approval; human policy approval | CURRENT-STATE §§7, 11 | Define accountable completion authority and exception workflow; validate against approved course | **YES** | 2026-09-19 |
| 10. Certificate / reporting / credit banking | **MISSING** | Generic reporting/database concepts | No NMLS regulatory issuance/banking acceptance | NMLS certificate, reporting export, credit banking, reconciliation, accepted operational evidence | Course/provider approval and NMLS reporting access | CURRENT-STATE §§12–13, 22 | Design after official IDs/rules; test reconciliation before launch | **YES** | 2026-09-19 |
| 11. Records / retention / operational procedures | **PARTIAL / MISSING ACCEPTANCE** | Event/audit concepts and draft contracts | Some local immutability/trace checks | NMLS-specific retention/retrieval, backup/restore proof, complaints/support, exception and incident procedures | Accountable operations review | CURRENT-STATE §§2, 7, 14, 16, 22 | Consolidate SOPs and perform retrieval/restore tabletop acceptance | **YES** | 2026-09-19 |
| 12. Stripe commerce readiness | **VERIFY / NOT LIVE** | Shared checkout, signed webhook, ledger, entitlement, refund architecture | Local code tests only; historical sandbox report | Current account/config read-back, NMLS product/price, full sandbox E2E, refund/duplicate evidence | Authorized Stripe test access; owner price; Gate 6 before sale | [Stripe Readiness](../commerce/STRIPE-READINESS.md); CURRENT-STATE §10 | Reconcile test objects and run approved sandbox acceptance; keep live off | **YES** for paid launch | 2026-09-19 |
| 13. Learner / reviewer end-to-end acceptance | **MISSING — portal working per owner after PR #28; reviewer credit version built 2026-11-20, not deployed, reviewer accounts not provisioned** | Learner and reviewer surfaces | Service tests and source artifact scan | Real browser learner/reviewer flow, auth/recovery, persistence, accessibility, deployment/schema evidence | Test accounts, approved environment, completed gates | CURRENT-STATE §§15, 17, 19, 21 | Execute scripted learner and reviewer acceptance with observed evidence | **YES** | 2026-09-19 |
| 14. Production launch | **BLOCKED** | Non-credit training capability exists | No commercial credit-bearing launch acceptance | All prior blocking gates, owner launch approval, verified production readiness | NMLS/BioSig/Stripe decisions and owner authorization | This board and CURRENT-STATE | Keep regulated enrollment, payment, completion, certificate, and credit off | **YES** | 2026-09-19 |

## Required state separation

`payment` → `payment entitlement` → `course enrollment` are separate from `course completion` → `regulatory completion` → `certificate` → `NMLS credit`.

The free training course is non-credit and must never be represented as approved NMLS CE. Payment or enrollment must never directly grant completion, regulatory completion, a certificate, or NMLS credit.

## Unified Admin adapter — 2026-09-19 local implementation

The existing console reads validated NMLS attempts instead of CA/TX blocks: 45 lessons, 8 modules, phase, safe final-attempt summaries, remediation and training completion. Source snapshots and activity reject invalid histories. Credit, certificates and reporting remain independently closed. The common media index includes 45 NMLS instructional targets and uses the existing signed Stream overlay; no asset was uploaded or marked playback-verified. Reviewer access uses the existing NMLS course/version grant and can be revoked without granting a Team role. [Acceptance record](../../admin/UNIFIED-ADMIN-ACCEPTANCE.md). Production migration/deployment and live-account acceptance are still required; no launch gate above is closed by local tests.

## SAFE PE foundations — public practice slice, 2026-09-30

**BUILT / PENDING RELEASE.** PE01 and PE02 are two substantial public foundation modules from a planned national 20-hour SAFE PE course. They are not the complete course and do not carry NMLS provider/course approval, validated instructional hours, enrollment, credit, a certificate, or completion reporting. The planned qualifying course still requires the remaining curriculum, independent SME/item review, genuine instructor/peer interaction, validated delivery and timing, protected assessment, and applicable approvals. This entry does not close any regulated-launch gate above or re-verify the historic external-access statuses.

The existing free-practice engine now has a separate `national-safe-pe-foundations` collection: 16 explained formative questions and 10 activities with 39 tasks across role/authority, licensing sources, mortgage calculations, and security/lien cases. Public practice remains free before, during, and after paid enrollment, without an account or checkout. Written responses are explicitly self-review. No instructor answer guide or protected CE/final question inventory is used as a public source.

Source and verification record: [PE foundations practice release](../../engineering/pe-foundations-practice-2026-09-30.md). The existing CE training identity, approval fields, authentication, payments, timers, and completion authority are unchanged. Production release and live-browser acceptance are separate from local implementation and require the controlled release described in that record.

## PE03/PE04 expansion — local candidate, 2026-09-30

**REVIEWED / PUBLIC PREVIEW UPDATE AUTHORIZED.** The next candidate expands the same public foundation collection to PE01–PE04: four lessons, 40 formative questions, 16 activities and 70 tasks. The new 24 questions retain all 96 authored option-level explanations; six new cases add 13 written self-review tasks and 18 independently checked numerical tasks. No private instructor package is imported. Each new module's 150 proposed elective minutes remain unvalidated.

The four-module diff has been reviewed and authorized to update the same public PR23 preview; `6a7aab9a9ffae03e441975e76281511cbefbef1d` is its prior two-module revision. Exact new-head and rendered acceptance are recorded in the release evidence. Production remains blocked on preservation of the separate live owner-OAuth overlay. This expansion changes no authentication, enrollment, payment, study-time, completion, certificate, approval or credit authority. Available practice remains free before, during and after paid enrollment. The full 20-hour course, remaining curriculum and genuine instructor/peer delivery are not complete.

See [PE03/PE04 integration record](../../engineering/pe-foundations-expansion-2026-09-30.md) for source provenance, validation, exact scope and release limits. This entry does not close any regulated-launch gate above.

## PE05/PE06 expansion — local candidate, 2026-09-30

**BUILT / REVIEWED / PUBLIC PREVIEW UPDATE AUTHORIZED.** PE05 Federal Mortgage Law and PE06 Ethics and Consumer Protection expand the candidate to six lessons, 76 formative questions, 25 activities and 99 tasks. The 36 new questions retain 144 option-level explanations; nine new cases add 20 written self-review tasks and nine independently checked numeric tasks. All 55 source identifiers resolve to public student citations, and the July 2026 Regulation B scope wording is preserved. Each module's 150 proposed minutes remains unvalidated. No instructor guide or protected final is imported.

The reviewed four-module revision is `42871e88cea8bd1c25ee7b0f9f420d748527ed56`; publication of the six-module candidate is authorized only to the same PR23 preview. Exact updated-head/deploy and rendered acceptance are retained in the release evidence. Focused checks (89 Node and two DOM), both builds and the privacy scan pass. Aggregate tests retain the same 57 baseline/fixture failures and 27 skips, so full CI is not green. Production remains held on exact preservation of the manual owner-OAuth deployment. No regulated-launch gate, authentication, payment, credit or completion authority changes. Practice remains free before, during and after paid enrollment. The full 20-hour curriculum, genuine OIL delivery and acceptance are still incomplete.

See [PE05/PE06 integration record](../../engineering/pe-law-ethics-expansion-2026-09-30.md) for provenance, scope, results and release limits.

## PE07/PE08 expansion — reviewed candidate, 2026-09-30

**BUILT / REVIEWED / PUBLIC PREVIEW UPDATE AUTHORIZED.** The local public draft now contains eight lessons, 100 formative questions, 33 activities and 151 tasks. PE07 Nontraditional Mortgage Products and PE08 Integrated Mortgage File Decisions add 24 original questions with 96 option explanations, 32 numerical tasks and 20 written self-review tasks. Independent review checked all new keys, references, rubrics, calculations and four calendar sequences; the Fannie Mae classroom-LTV versus delivery-rounding distinction was corrected before publication review.

PE07 and PE08 each have 100 proposed, unvalidated minutes. The eight-module design budget is 1,000 proposed minutes with 3 federal-law, 3 ethics, 2 nontraditional and 12 elective education-hour equivalents. This is not measured study time, accepted category allocation, approval or a qualifying 20-hour offering. Genuine OIL interaction, human SME/accessibility acceptance, timing validation, protected assessment and applicable approvals remain missing gates. Public practice awards no hours, credit or certificate and stays free before, during and after paid enrollment.

The preceding six-module public preview is `5ce2e3aff619721b73910453708390ba0f20a2ce`. The eight-module update is authorized only for the same PR23 preview; exact updated-head/deploy and rendered acceptance are retained in the release evidence. The eight-module candidate passes 91 focused Node tests, two DOM tests, both builds and the privacy scan. Aggregate tests still have the same 57 baseline/fixture failures and 27 skips; full CI is not green. No auth, backend, CE, Netlify configuration, payment or completion-authority changes. Production remains held on preserving the separate manual owner-OAuth deployment. This entry closes no regulated-launch gate above.

See [PE07/PE08 integration record](../../engineering/pe-product-file-expansion-2026-09-30.md) for exact scope, source integrity, privacy boundaries and validation limits.

## PE03 document evidence lab — preview candidate, 2026-10-01

**BUILT / PUBLIC PREVIEW CANDIDATE.** A supplemental PE03 lab adds ten fictional source excerpts, sixteen evidence tasks, thirty-six distinct numeric checks and two alternative evidence paths to the existing eight-module public practice. It adds no module or proposed instructional minutes. Original lessons, quizzes and cases remain unchanged. Browser-local submitted versions support learner revision; no instructor, peer, timing, identity or completion service is represented.

The candidate is limited to the existing PR23 preview and includes the explicit Read-mode link correction. Qualifying OIL delivery, actual timing, human acceptance, protected final assessment and regulatory approval remain separate open gates. Production, CE, owner OAuth, payments and all credit authority remain unchanged. Aggregate tests retain the same 57 known failures and 27 skips; full CI is not green.

See [PE03 evidence-lab implementation and remaining OIL work](../../engineering/pe-evidence-lab-2026-10-01.md). This entry closes no regulated-launch gate above.

## PE03 private cohort evidence — local-only trial, 2026-10-01

**SOURCE PRESENT / LOCAL PASS / DISABLED / NONCREDIT.** A separate PE03 definition, default-off private cohort/API, server observation sample and immutable learner → distinct peer → assigned instructor → learner revision chain are available for parent review. Draft SQL was executed only in embedded PGlite with synthetic identities and modeled prerequisites. Twenty focused tests and the JSDOM/local-HTTP/PGlite flow pass. Technical samples of approximately 39 seconds per learner do not validate lesson duration or a 20-hour course.

No publication, live migration, approval, credit, certificate or banking authority is established. Real rendered Chromium was blocked by the local socket sandbox; actual-schema/hosted-auth verification, native concurrent PostgreSQL acceptance, cumulative OIL policy, timing study, human SME, protected PE final and regulatory gates remain open. Public free practice, CE/OSS and the owner-OAuth overlay are unchanged. Aggregate failures remain the same 57 known identities; full CI is not green.

See [local cohort implementation and acceptance limits](../../engineering/pe03-private-cohort-local-2026-10-01.md). This entry closes no regulated-launch gate above.

### PE03 instructor correction and isolated CI proposal — 2026-10-01

The initial local cohort candidate is **superseded/local-incomplete**: it failed closed when real staff fresh-action authentication lacked required request metadata/client integration. The narrow new-handler/page correction passes 27 focused tests, including consumed-proof rejection and instructor lost-response recovery with a fresh proof and one immutable feedback event. Existing auth/OAuth and CE code were not changed. The isolated native PostgreSQL/Chromium workflow is prepared but has **not run**; neither environment-limited gate is closed. All enablement and credit flags remain off. See [correction evidence and CI review scope](../../engineering/pe03-isolated-ci-proposal-2026-10-01.md).


### Verified PE03 acceptance and 25-unit extension — 2026-10-01

The earlier PE03 native/browser pending entries above are superseded for the bounded PE03 slice by successful isolated run36853453698 at147cfe8faddd7308cdc56e64af0bfb354f575200. That result remains default-disabled/noncredit and does not close hosted Auth, timing, human review or regulated-launch gates.

A separate private25-unit teaching workbench now passes local embedded PostgreSQL/service/HTTP and DOM acceptance. It preserves the eight lesson manuscripts, links course-wide roster authority and per-unit teaching chains, and reconciles scoped time/category exports. The protected final remains locked and all credit/certificate/banking flags remain false. Native/rendered acceptance for this new extension is PENDING; no full20-hour readiness or production change is established. See [scope, evidence and remaining completion path](../../engineering/pe-course-workbench-2026-10-01.md).


### 25-unit isolated technical acceptance — October 1, 2026

**SCOPED NATIVE/RENDERED PASS; PRIVATE DRAFT; DISABLED; NONCREDIT.** Application commit `44a9a942ad770639aba82645228b97fa864dabc8` passed [isolated run 36915541534](https://github.com/westccmortgage/statecourse/actions/runs/36915541534). All 25-unit teaching chains and scoped timing/category exports pass native PostgreSQL acceptance; rendered Chromium verifies actual lifecycle interruptions, recovery, adverse-order dialogue, navigation and downloaded evidence. Desktop/mobile captures were inspected. Upstream Auth is synthetic; accelerated test clocks do not validate proposed duration. The previous extension-native/rendered pending entry above is superseded for this bounded scope only.

Protected PE assessment, check-response/teaching-quality acceptance, cumulative OIL timing policy, lesson chunking, representative timing, human SME review, hosted identity/ROCS, real roster operations, reporting, external approval and the owner-OAuth-preserving release remain open. No merge, preview, deployment, live migration, filing, payment or credit authority is established.

### 2026-10-01 protected PE final candidate

Private default-disabled implementation adds 50 protected items / 25-question server forms, 18/25 threshold, complementary retake after fresh accepted remediation checks, immutable attempt/receipt history and current-eligibility rechecks. Exact bank `e151abc123d816762a0c40fd9612dccc81aa83ec4e60fcebb2521798e8221565` has scoped independent AI source/math review; human SME and regulatory release remain separate false gates. Local focused tests are available; exact-head native/concurrency/Chromium acceptance is pending. See [bounded engineering status](../../engineering/pe-final-assessment-2026-10-01.md). This does not alter the accepted 25-unit application evidence at `44a9a942ad770639aba82645228b97fa864dabc8` or establish full 20-hour, approval, hosted, certificate or banking readiness.

### PE delivery and preserved-reading continuation

Protected final exact head `0ec1a528182afe91dc15ca5fae722c6e6628d27f` passed isolated native/Chromium run `36927200796`; human SME/regulatory/hosted release remains unestablished. The next local candidate connects actor-wide PE restriction reservations, break/rest controls and bounded display to teaching/final delivery, plus lossless chunked reading. Provider threshold interpretation remains explicitly unapproved; planned 1,000 minutes remain unvalidated. Its native/rendered acceptance is pending. [Scope, normative sources and remaining gates](../../engineering/pe-oil-delivery-2026-10-01.md).

### Private onboarding and prerequisite gate continuation — October 2, 2026

**LOCAL SOURCE PASS; EXACT-HEAD NATIVE CI PENDING; DISABLED; NONCREDIT.** A PR 24 continuation based on accepted head `007d9bdda712d9a2a475bf1733775fb7f97895f1` adds transactional disabled roster setup, immutable legacy/new offering identity, scoped assigned-instructor inspection/revocation, verified-source ROCS presentation/acceptance receipts, and a shared fail-closed gate before policy reservation, instruction, or protected-final eligibility. Embedded PostgreSQL tests cover two learners, original-request recovery, exact version/hash/time, rollback, revocation, and no pre-readiness reservation. Local real Chrome desktop/mobile readiness navigation passes. Existing focused teaching/final/OIL regressions remain green.

No genuine ROCS artifact, trusted hosted identity/BioSig evidence, migration, enablement, deployment, representative timing, human review, provider-policy adoption, or regulatory authority is established. All credit/certificate/banking and release gates remain false. Exact-head native CI and the hosted acceptance gates listed in the [bounded engineering record](../../engineering/pe-onboarding-readiness-2026-10-02.md) remain open.
