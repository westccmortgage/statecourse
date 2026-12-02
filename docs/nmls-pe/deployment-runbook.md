# SAFE PE (20-hour, OIL): deployment runbook

Written 2026-12-01 on `integration/pe-oil-20261201`. **Not run.** Nothing below has been
applied to the hosted database or to Netlify. Every step is for the owner (or the browser
session the owner directs), one at a time, with the result recorded before the next step.

The course stays noncredit and private throughout: every table returns
`creditEligible`, `certificateEligible` and `bankingEligible` as false. Nothing here is an NMLS
filing step.

## 0. Before starting

- The branch is merged to main by the owner and deployed with every PE flag still unset.
  Deploying the code with the flags unset changes nothing for learners: each PE endpoint
  answers 404 `pe_course_disabled` / `pe_final_disabled`.
- Record the current values of the four flags (step 3). Today all four are unset.
- Take a database backup or a Supabase point-in-time marker and write its time down.

## 1. Read-only checks against the hosted schema

Run in the Supabase SQL editor of the StateCourse project. All are `select`s.

```sql
-- 1a. Prerequisites the drafts reference
select column_name from information_schema.columns
 where table_schema='public' and table_name='students' and column_name in ('id','email','account_status');      -- expect 3 rows
select count(*) from information_schema.views
 where table_schema='public' and table_name='current_staff_actor_bindings';                                      -- expect 1
select column_name from information_schema.columns
 where table_schema='public' and table_name='current_staff_actor_bindings'
   and column_name in ('auth_user_id','actor_role','scope_state','binding_status','effective_at','expires_at');   -- expect 6
select count(*) from pg_roles where rolname in ('anon','authenticated','service_role');                          -- expect 3
select count(*) from pg_proc where proname='gen_random_uuid';                                                    -- expect >= 1

-- 1b. Nothing PE exists yet (each expect 0; anything else: stop and ask)
select count(*) from information_schema.tables where table_schema='public' and table_name like 'pe\_course\_%';
select count(*) from information_schema.tables where table_schema='public' and table_name like 'pe\_final\_%';
select count(*) from pg_proc where proname like 'pe\_course\_%' or proname like 'pe\_final\_%';

-- 1c. Video pipeline objects used by the unit video slot
select count(*) from information_schema.views  where table_schema='public' and table_name='console_video_delivery'; -- expect 1
select count(*) from information_schema.tables where table_schema='public' and table_name='video_assets';           -- expect 1
select id, state, approval_status, enrollment_enabled from courses where id='national-pe-oil-noncredit-v1';          -- expect 0 rows today
```

If 1a or 1c fails, stop: the drafts were written against main as of 2026-12-01.

## 2. Apply the SQL drafts, in this order

Each file is one transaction (`begin; … commit;`). Apply one, run its check, then the next.

| # | File | Check after applying |
|---|------|----------------------|
| 1 | `database/drafts/pe-course-workbench.sql` | `select enabled from pe_course_settings;` → `false` |
| 2 | `database/drafts/pe-course-check-items.sql` (generated; confirm `node scripts/build-pe-course-check-items.mjs --check` passes first) | `select digest,item_count,quiz_pass_percent from pe_course_check_bank;` → digest printed in the file header, `100`, `70`; `select count(*) from pe_course_check_items;` → `100` |
| 3 | `database/drafts/pe-course-questions.sql` | `select count(*) from pe_course_questions;` → `0` |
| 4 | `database/drafts/pe-course-instructor-notices.sql` | `select count(*) from pe_course_instructor_notices;` → `0` |
| 5 | `database/drafts/pe-final-assessment.sql` | `select count(*) from pe_final_settings;` → `0` (no row means the final is off) |

Not applied: `pe-course-live-room.sql` (lets learners read each other; off by owner decision)
and `pe03-cohort-evidence.sql` (older single-unit prototype; stays off).

After all five, confirm browser roles have nothing:

```sql
select table_name, grantee, privilege_type from information_schema.role_table_grants
 where table_schema='public' and (table_name like 'pe\_course\_%' or table_name like 'pe\_final\_%')
   and grantee in ('anon','authenticated','public');                                                             -- expect 0 rows
```

### Rollback of step 2

While no learner record exists, the drafts only add objects. To remove them, drop in reverse
order (final, notices, questions, check items, workbench): the tables and functions each file
creates are listed in its `create` lines. Once a learner record exists, do not drop: set
`update pe_course_settings set enabled=false;` and unset the flags instead, and keep the records.

## 3. Netlify flags (production context)

| Flag | Value now | Set to | Rollback |
|------|-----------|--------|----------|
| `STATECOURSE_PE_COURSE_ENABLED` | unset | `true` only for the test roster walk-through | unset |
| `STATECOURSE_PE_FINAL_ENABLED` | unset | leave unset until the final is reviewed (SME, regulatory) | unset |
| `STATECOURSE_PE_LIVE_ROOM_ENABLED` | unset | leave unset (owner decision: no learner-to-learner channel) | — |
| `STATECOURSE_PE03_COHORT_ENABLED` | unset | leave unset (prototype) | — |

Record the previous value (unset) and the time of each change in the board. A flag change needs
a redeploy to take effect; rollback is unset plus redeploy.

The database switch is separate: `update pe_course_settings set enabled=true;` only after the
flag is on and the test roster exists. Rollback: `update pe_course_settings set enabled=false;`.

## 4. Test roster: one instructor, one student

Use two real StateCourse accounts the owner controls. Fictional course material only.

1. Instructor: an account with an active staff binding of role `instructor`
   (`current_staff_actor_bindings`). Check: `select * from current_staff_actor_bindings where auth_user_id='<instructor id>';`.
2. Register the ROCS V4 document the learner will see (owner supplies the exact text and its
   official source; nothing here writes that text):
   ```sql
   insert into pe_course_rocs_documents(version,document_hash,rendered_hash,full_text,source_reference,source_verified_at)
   values('4','<sha256 of the official document>','<sha256 of the text as rendered>','<exact text>','<official URL>','<when verified>');
   ```
   The page shows `full_text`; acceptance is logged against the hashes and kept.
3. Create the roster on the staff page `/admin/pe-course-setup/` (owner or administrator):
   mode `prerequisite_bound`, time zone, offering open and close (at most 366 days), the
   instructor, the one learner, ROCS version 4 and the two hashes. It is created disabled.
4. On the same page, set the learner's track: 5, 10 or 14 days and the purchase time. The
   learner must start within 30 days of purchase, and the track must end before the offering
   closes.
5. Identity: the learner gives their NMLS ID on the readiness page; the instructor checks the ID
   photo at the start (open decision, see below) and records it:
   ```sql
   update pe_course_identity_evidence set status='verified',evidence_reference='<where the check is recorded>',verified_at=now()
    where course_id='<roster id>' and actor_id='<learner id>';
   ```
6. Enable the roster and its 25 units:
   ```sql
   update pe_course_rosters set enabled=true where id='<roster id>';
   update pe_course_cohorts set enabled=true where course_id='<roster id>';
   ```
7. Learner: `/student/pe-readiness/?course=<roster id>` → accept ROCS → "Start my course now".
   The track clock starts at that click.

## 5. Unit videos (optional for the walk-through)

A unit works with no video. To show one, the admin Course video page needs a `courses` row for
`national-pe-oil-noncredit-v1` (owner decision; the PE course is not a state course, so the
`state` value must be chosen), then each video goes through the existing 13 release conditions
and is placed on screen `<unit>-intro` (for example `3a-intro`) of delivery `PE03`. The pipeline
refuses a PE asset over 300 seconds. The page also needs the key-point call-outs from the
reviewed script entered in `config/nmls/pe-course-video.mjs`; until then a placed video is held
back with `callouts_missing`.

## 6. Walk-through checks (live, by the owner)

- Learner: reads a unit, answers its section checks (a wrong answer explains the chosen option),
  completes it; the module quiz opens after the last unit of the module.
- Learner: hands in the 3A assignment; the instructor sees "New for you: written assignment"
  on the course page and gives feedback; the learner then completes 3A.
- Learner: asks a question; the instructor sees it in "New for you" and answers.
- After the track end the course closes for the learner (`pe_course_window_closed`).
- Final: stays off (step 3) until it is reviewed.

## Open decisions (not decided here)

- Who the delivery instructor is.
- How PE learners are identified. Proposal on record: NMLS ID plus an ID photo checked by the
  instructor at the start.
- Whether NMLS accepts an avatar presenter for an instructor-led course.
- Channel and address for instructor notices outside the app (email or text). Only the in-app
  list is built.
