-- DRAFT: private NONCREDIT assessment only. Never applied to a connected service.
-- Depends on the reviewed pe-course-workbench draft (with pe-course-check-items.sql loaded)
-- and the existing staff binding view.
--
-- Reading-first eligibility (owner decision 2026-12-01): all 25 units complete, the five
-- written assignments reviewed by the assigned instructor, the eight module quizzes passed and
-- the two final cases recorded. The former instructor-reviewed learning check per unit (25
-- reviews per learner) is retired; automatic section checks gate each unit instead.
begin;
create table pe_final_settings (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 course_hash text not null, bank_digest text not null, source_review_verified boolean not null default false,
 human_sme_verified boolean not null default false, human_sme_reference text,
 regulatory_release_verified boolean not null default false, regulatory_release_reference text,
 rocs_document_hash text,
 check(course_hash ~ '^[a-f0-9]{64}$'), check(bank_digest ~ '^[a-f0-9]{64}$')
);
create table pe_final_bank_items (
 bank_digest text not null, item_id text not null, unit_id text not null, module_id text not null,
 correct_choice text not null check(correct_choice in ('A','B','C','D')), primary key(bank_digest,item_id)
);
create table pe_final_prerequisites (
 course_id uuid not null references pe_course_rosters(id), actor_id uuid not null references students(id),
 identity_verified boolean not null default false, identity_reference text,
 rocs_version text, rocs_document_hash text, rocs_accepted_at timestamptz,
 delivery_policy_verified boolean not null default false, lock_token boolean not null default true check(lock_token), delivery_policy_id text, delivery_policy_reference text, primary key(course_id,actor_id)
);
create table pe_final_actor_state (
 course_id uuid not null references pe_course_rosters(id), actor_id uuid not null references students(id),
 revision integer not null default 0, primary key(course_id,actor_id)
);
create table pe_final_attempts (
 id uuid primary key, course_id uuid not null references pe_course_rosters(id),actor_id uuid not null references students(id),
 bank_digest text not null, number integer not null check(number in (1,2)), form jsonb not null,
 state text not null check(state in ('active','submitted','expired')), started_at timestamptz not null, expires_at timestamptz not null,
 answers jsonb, grade jsonb, graded_at timestamptz, unique(course_id,actor_id,number)
);
create table pe_final_receipts (
 course_id uuid not null,actor_id uuid not null,request_id uuid not null,
 request jsonb not null,response jsonb not null,primary key(course_id,actor_id,request_id)
);
create function pe_final_attempt_guard() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if tg_op='DELETE' or old.state<>'active' then raise exception 'pe_final_attempt_immutable';end if;
 if (new.id,new.course_id,new.actor_id,new.bank_digest,new.number,new.form,new.started_at,new.expires_at)
 is distinct from (old.id,old.course_id,old.actor_id,old.bank_digest,old.number,old.form,old.started_at,old.expires_at)
 then raise exception 'pe_final_attempt_immutable';end if;
 if new.state='expired' then
  if new.answers is not null or new.grade is not null or new.graded_at is not null then raise exception 'pe_final_attempt_immutable';end if;
 elsif new.state<>'submitted' or new.answers is null or new.grade is null or new.graded_at is null then raise exception 'pe_final_attempt_immutable';end if;
 return new;
end$$;
create trigger pe_final_attempt_immutable before update or delete on pe_final_attempts for each row execute function pe_final_attempt_guard();
create trigger pe_final_bank_immutable before update or delete on pe_final_bank_items for each row execute function pe_course_immutable();
create trigger pe_final_receipts_immutable before update or delete on pe_final_receipts for each row execute function pe_course_immutable();

-- Counts the four eligibility conditions from pinned course evidence. Only records of active
-- learner memberships in enabled cohorts count; feedback counts only from the assigned instructor.
create function pe_final_eligibility(cid uuid,p_actor uuid,roster pe_course_rosters) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
select jsonb_build_object(
 'unitsComplete',(select count(distinct c.unit_id) from pe_course_cohorts c join pe_course_events e on e.cohort_id=c.id and e.actor_id=p_actor and e.kind='complete'
   join pe_course_members m on m.cohort_id=c.id and m.actor_id=p_actor and m.active and m.role='student' where c.course_id=cid and c.enabled),
 'assignmentsReviewed',(select count(distinct c.unit_id) from pe_course_cohorts c join pe_course_events s on s.cohort_id=c.id and s.actor_id=p_actor and s.kind='submit'
   join pe_course_events f on f.cohort_id=c.id and f.kind='feedback' and f.target_id=s.id and f.actor_id=roster.assigned_instructor_id
   join pe_course_members m on m.cohort_id=c.id and m.actor_id=p_actor and m.active and m.role='student' where c.course_id=cid and c.enabled and pe_course_assignment_unit(c.unit_id)),
 'moduleQuizzesPassed',(select count(distinct q.module_id) from pe_course_quiz_attempts q where q.course_id=cid and q.actor_id=p_actor and q.passed),
 'finalCasesDone',(select count(distinct c.unit_id) from pe_course_cohorts c join pe_course_events s on s.cohort_id=c.id and s.actor_id=p_actor and s.kind='submit'
   join pe_course_members m on m.cohort_id=c.id and m.actor_id=p_actor and m.active and m.role='student' where c.course_id=cid and c.enabled and pe_course_case_unit(c.unit_id)))
$$;

create function pe_final_holds(cid uuid,p_actor uuid,settings pe_final_settings,roster pe_course_rosters,current_attempt pe_final_attempts,now_at timestamptz,full_check boolean) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare holds jsonb:='[]';prerequisite pe_final_prerequisites;complete_units integer;missing integer;readiness jsonb;e jsonb;
begin
 perform 1 from pe_course_cohorts c join pe_course_members m on m.cohort_id=c.id and m.actor_id=p_actor where c.course_id=cid order by c.unit_id for share of c,m;
 perform 1 from students i join pe_course_roster_members m on m.actor_id=i.id and m.course_id=cid where i.id=roster.assigned_instructor_id for share of i,m;
 select * into prerequisite from pe_final_prerequisites where course_id=cid and actor_id=p_actor for share;
 -- Every potentially waiting authority lock is held before the time-sensitive
 -- binding/consent checks. The caller rechecks the window after this evaluator.
 now_at:=pe_course_now();
 if not exists(select 1 from students i join pe_course_roster_members m on m.actor_id=i.id and m.course_id=cid and m.role='instructor' and m.active join current_staff_actor_bindings b on b.auth_user_id=i.id and b.actor_role='instructor' and b.scope_state is null and b.binding_status='active' and (b.effective_at is null or b.effective_at<=now_at) and (b.expires_at is null or b.expires_at>now_at) where i.id=roster.assigned_instructor_id and i.account_status='active') then holds:=holds||'"instructor_required"'::jsonb;end if;
 -- Eligibility is derived from pinned server evidence, never browser flags.
 if not settings.source_review_verified then holds:=holds||'"bank_source_review_required"'::jsonb;end if;
 if not settings.human_sme_verified or coalesce(length(settings.human_sme_reference),0)=0 then holds:=holds||'"human_sme_required"'::jsonb;end if;
 if not settings.regulatory_release_verified or coalesce(length(settings.regulatory_release_reference),0)=0 then holds:=holds||'"regulatory_release_required"'::jsonb;end if;
 if (select count(*) from pe_final_bank_items where bank_digest=settings.bank_digest)<>50 then holds:=holds||'"bank_incomplete"'::jsonb;end if;
 if roster.offering_mode='prerequisite_bound' then
  readiness:=pe_course_readiness(p_actor,cid,false);
  if not coalesce((readiness->>'ready')::boolean,false) then holds:=holds||(readiness->'holds');end if;
 else
  if prerequisite.actor_id is null or not prerequisite.identity_verified or coalesce(length(prerequisite.identity_reference),0)=0 then holds:=holds||'"identity_required"'::jsonb;end if;
  if prerequisite.rocs_version is distinct from '4' or prerequisite.rocs_document_hash is distinct from settings.rocs_document_hash or prerequisite.rocs_document_hash!~'^[a-f0-9]{64}$' or prerequisite.rocs_document_hash is null or prerequisite.rocs_accepted_at is null or prerequisite.rocs_accepted_at>now_at or prerequisite.rocs_accepted_at>(select min(e.occurred_at) from pe_course_events e join pe_course_cohorts c on c.id=e.cohort_id where c.course_id=cid and e.actor_id=p_actor) then holds:=holds||'"rocs_required"'::jsonb;end if;
  if prerequisite.delivery_policy_verified is distinct from true or prerequisite.delivery_policy_id is distinct from 'pe-oil-restriction-draft-v1' or coalesce(length(prerequisite.delivery_policy_reference),0)=0 then holds:=holds||'"delivery_policy_required"'::jsonb;end if;
 end if;
 if (select count(*) from pe_course_cohorts where course_id=cid)<>25 then holds:=holds||'"teaching_required"'::jsonb;end if;
 e:=pe_final_eligibility(cid,p_actor,roster);
 if (e->>'unitsComplete')::integer<>25 then holds:=holds||'"teaching_required"'::jsonb;end if;
 if (e->>'assignmentsReviewed')::integer<>5 then holds:=holds||'"assignments_required"'::jsonb;end if;
 if (e->>'moduleQuizzesPassed')::integer<>8 then holds:=holds||'"module_quizzes_required"'::jsonb;end if;
 if (e->>'finalCasesDone')::integer<>2 then holds:=holds||'"final_cases_required"'::jsonb;end if;
 -- After a failed first attempt, each module named for remediation needs a quiz passed again
 -- after the grade, before the second attempt.
 if full_check and current_attempt.grade->>'passed'='false' then
  select count(*) into missing from jsonb_array_elements_text(coalesce(current_attempt.grade->'remediationModules','[]'::jsonb)) r(module)
   where not exists(select 1 from pe_course_quiz_attempts q where q.course_id=cid and q.actor_id=p_actor and q.module_id=r.module and q.passed and q.submitted_at>current_attempt.graded_at);
  if missing<>0 then holds:=holds||'"remediation_required"'::jsonb;end if;
 end if;
 if full_check then
 if current_attempt.grade->>'passed'='true' then holds:=holds||'"already_passed"'::jsonb;elsif current_attempt.state='expired' or (current_attempt.number=2 and current_attempt.state<>'active') then holds:=holds||'"staff_review_required"'::jsonb;end if;
 end if;
 return holds;
end$$;

create function pe_final_command(p_actor uuid,p_role text,p_request jsonb,p_candidate jsonb default null) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 settings pe_final_settings; roster pe_course_rosters; prerequisite pe_final_prerequisites;
 current_attempt pe_final_attempts; receipt pe_final_receipts; track pe_course_learner_tracks; closes_at timestamptz;
 cid uuid; rid uuid; tid uuid; unit text; op text; now_at timestamptz; actor_revision integer:=0;
 payload jsonb; output jsonb; holds jsonb:='[]'; candidate_id uuid; count_correct integer;
 missing integer; complete_units integer; valid_keys text[]; computed_grade jsonb; failed_modules jsonb; delivery jsonb;
begin
 if p_actor is null or p_role not in ('student','instructor') or jsonb_typeof(p_request)<>'object' then raise exception 'pe_final_invalid_request'; end if;
 op:=p_request->>'operation';valid_keys:=array['operation','courseId','courseHash','bankDigest'];
 if op not in ('snapshot','begin','submit') or op is null then raise exception 'pe_final_invalid_request'; end if;
 if op<>'snapshot' then valid_keys:=valid_keys||array['requestId','expectedRevision']; end if;
 if op='submit' then valid_keys:=valid_keys||array['attemptId','answers']; end if;
 if (select count(*) from jsonb_object_keys(p_request))<>cardinality(valid_keys) or exists(select 1 from jsonb_object_keys(p_request) k where not(k=any(valid_keys))) then raise exception 'pe_final_invalid_request'; end if;
 begin cid:=(p_request->>'courseId')::uuid;rid:=(p_request->>'requestId')::uuid;
 if op<>'snapshot' and (rid is null or jsonb_typeof(p_request->'expectedRevision') is distinct from 'number' or (p_request->>'expectedRevision')!~'^(0|[1-9][0-9]*)$') then raise exception 'bad';end if;
 exception when others then raise exception 'pe_final_invalid_request'; end;
 perform 1 from pe_course_settings where singleton for share;
 if not found or not exists(select 1 from pe_course_settings where singleton and enabled) then raise exception 'pe_final_disabled';end if;
 select * into settings from pe_final_settings where singleton for share;
 if not found or not settings.enabled or not exists(select 1 from pe_course_settings where singleton and enabled) then raise exception 'pe_final_disabled'; end if;
 if settings.course_hash is distinct from p_request->>'courseHash' or settings.bank_digest is distinct from p_request->>'bankDigest' then raise exception 'pe_final_content_changed'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,0));
 select * into roster from pe_course_rosters where id=cid and enabled for share;
 if not found or roster.content_hash<>settings.course_hash then raise exception 'pe_final_access_denied'; end if;
 now_at:=pe_course_now();if now_at<roster.opens_at or now_at>=roster.closes_at then raise exception 'pe_final_window_closed'; end if;
 perform 1 from students s join pe_course_roster_members m on m.actor_id=s.id where s.id=p_actor and s.account_status='active' and m.course_id=cid and m.active and m.role=p_role for share of s,m;
 if not found then raise exception 'pe_final_access_denied'; end if;
 now_at:=pe_course_now();if now_at<roster.opens_at or now_at>=roster.closes_at then raise exception 'pe_final_window_closed';end if;
 if p_role='instructor' then
  if roster.assigned_instructor_id<>p_actor or not exists(select 1 from current_staff_actor_bindings where auth_user_id=p_actor and actor_role='instructor' and scope_state is null and binding_status='active' and (effective_at is null or effective_at<=now_at) and (expires_at is null or expires_at>now_at)) or op<>'snapshot' then raise exception 'pe_final_access_denied';end if;
 end if;
 if p_role='student' then delivery:=pe_course_policy_access(p_actor,cid,'grant');end if;
 if p_role='student' and op<>'snapshot' and not(delivery->>'allowed')::boolean then raise exception 'pe_final_delivery_paused';end if;
 -- A learner's exam ends no later than the end of their own track.
 select * into track from pe_course_learner_tracks where course_id=cid and actor_id=p_actor;
 closes_at:=case when p_role='student' then least(roster.closes_at,track.ends_at) else roster.closes_at end;
 select revision into actor_revision from pe_final_actor_state where course_id=cid and actor_id=p_actor for update;actor_revision:=coalesce(actor_revision,0);
 select * into current_attempt from pe_final_attempts where course_id=cid and actor_id=p_actor order by number desc limit 1 for update;
 now_at:=pe_course_now();
 -- Snapshot commits a terminal expiration rather than resurrecting a form if a
 -- later clock adjustment occurs. No score is fabricated for an incomplete form.
 if op='snapshot' and current_attempt.state='active' and now_at>=current_attempt.expires_at then
  update pe_final_attempts set state='expired' where id=current_attempt.id returning * into current_attempt;
  actor_revision:=actor_revision+1;insert into pe_final_actor_state values(cid,p_actor,actor_revision) on conflict(course_id,actor_id) do update set revision=excluded.revision;
 end if;
 now_at:=pe_course_now();
 if now_at<roster.opens_at or now_at>=roster.closes_at then raise exception 'pe_final_window_closed';end if;
 if op in ('begin','submit') then
  holds:=pe_final_holds(cid,p_actor,settings,roster,current_attempt,now_at,op='begin');
  now_at:=pe_course_now();
  if now_at<roster.opens_at or now_at>=roster.closes_at then raise exception 'pe_final_window_closed';end if;
  if jsonb_array_length(holds)>0 then raise exception 'pe_final_prerequisites_required';end if;
 end if;
 if op<>'snapshot' then
  select * into receipt from pe_final_receipts where course_id=cid and actor_id=p_actor and request_id=rid;
  if found then
   if receipt.request<>p_request then raise exception 'pe_final_idempotency_conflict';end if;
   holds:=pe_final_holds(cid,p_actor,settings,roster,current_attempt,pe_course_now(),true);
   now_at:=pe_course_now();
   if now_at<roster.opens_at or now_at>=roster.closes_at then raise exception 'pe_final_window_closed';end if;
   if p_role='instructor' and holds ? 'instructor_required' then raise exception 'pe_final_access_denied';end if;
   if op='begin' and jsonb_array_length(holds)>0 then raise exception 'pe_final_prerequisites_required';end if;
   if op='begin' and (current_attempt.id is distinct from (receipt.response->'attempt'->>'id')::uuid or current_attempt.state<>'active' or current_attempt.expires_at<=now_at) then raise exception 'pe_final_attempt_conflict';end if;
   return receipt.response||jsonb_build_object('serverAt',now_at,'holds',holds,'delivery',delivery);
  end if;
  if actor_revision<>(p_request->>'expectedRevision')::integer then raise exception 'pe_final_revision_conflict';end if;
 end if;
 if op='submit' then
  if (select count(*) from pe_course_cohorts c join pe_course_members m on m.cohort_id=c.id and m.actor_id=p_actor and m.active and m.role='student' where c.course_id=cid and c.enabled)<>25 or (select count(*) from pe_final_bank_items where bank_digest=settings.bank_digest)<>50 then raise exception 'pe_final_prerequisites_required';end if;
  if current_attempt.id is distinct from (p_request->>'attemptId')::uuid or current_attempt.state<>'active' then raise exception 'pe_final_attempt_conflict';end if;
  if now_at>=current_attempt.expires_at then raise exception 'pe_final_attempt_expired';end if;
  if jsonb_typeof(p_request->'answers')<>'object' or (select count(*) from jsonb_object_keys(p_request->'answers'))<>25 or exists(select 1 from jsonb_each_text(p_request->'answers') a where not(current_attempt.form->'questionIds' ? a.key) or a.value not in ('A','B','C','D')) then raise exception 'pe_final_invalid_answers';end if;
  select count(*) into count_correct from pe_final_bank_items i join jsonb_each_text(p_request->'answers') a on a.key=i.item_id where i.bank_digest=settings.bank_digest and a.value=i.correct_choice;
  select coalesce(jsonb_agg(distinct i.module_id order by i.module_id),'[]') into failed_modules from pe_final_bank_items i join jsonb_each_text(p_request->'answers') a on a.key=i.item_id where i.bank_digest=settings.bank_digest and a.value<>i.correct_choice;
  computed_grade:=jsonb_build_object('passed',count_correct>=18,'correct',count_correct,'total',25,'requiredCorrect',18,'percent',count_correct*4,'disposition',case when count_correct>=18 then 'private_final_passed' when current_attempt.number=1 then 'remediation_required' else 'staff_review_required' end,'remediationModules',case when count_correct>=18 then '[]'::jsonb else failed_modules end,'assignedCreditMs',0,'creditEligible',false,'certificateEligible',false,'bankingEligible',false);
  update pe_final_attempts set state='submitted',answers=p_request->'answers',grade=computed_grade,graded_at=now_at where id=current_attempt.id returning * into current_attempt;tid:=current_attempt.id;
 end if;
 holds:=pe_final_holds(cid,p_actor,settings,roster,current_attempt,pe_course_now(),true);
 if op='begin' then
  if current_attempt.state='active' then raise exception 'pe_final_attempt_active';end if;
  if jsonb_array_length(holds)>0 then raise exception 'pe_final_prerequisites_required';end if;
  if jsonb_typeof(p_candidate)<>'object' or p_candidate->>'actorId'<>p_actor::text or p_candidate->>'courseId'<>cid::text or p_candidate->>'bankDigest'<>settings.bank_digest or (p_candidate->>'number')::integer<>coalesce(current_attempt.number,0)+1 or jsonb_array_length(p_candidate->'questionIds')<>25 then raise exception 'pe_final_candidate_invalid';end if;
  if (select count(distinct q) from jsonb_array_elements_text(p_candidate->'questionIds') q)<>25 or exists(select 1 from jsonb_array_elements_text(p_candidate->'questionIds') q where not exists(select 1 from pe_final_bank_items where bank_digest=settings.bank_digest and item_id=q)) or (select count(distinct i.unit_id) from pe_final_bank_items i where bank_digest=settings.bank_digest and p_candidate->'questionIds' ? i.item_id)<>25 then raise exception 'pe_final_candidate_invalid';end if;
  if jsonb_typeof(p_candidate->'optionOrder')<>'object' or (select count(*) from jsonb_object_keys(p_candidate->'optionOrder'))<>25 or exists(select 1 from jsonb_array_elements_text(p_candidate->'questionIds') q where jsonb_typeof(p_candidate->'optionOrder'->q)<>'array' or jsonb_array_length(p_candidate->'optionOrder'->q)<>4 or (select count(distinct v) from jsonb_array_elements_text(p_candidate->'optionOrder'->q) v where v in ('A','B','C','D'))<>4) then raise exception 'pe_final_candidate_invalid';end if;
  if current_attempt.number=1 and exists(select 1 from jsonb_array_elements_text(p_candidate->'questionIds') q where current_attempt.form->'questionIds' ? q) then raise exception 'pe_final_retake_overlap';end if;
  if to_timestamp((p_candidate->>'expiresAt')::bigint/1000.0)<=now_at or to_timestamp((p_candidate->>'expiresAt')::bigint/1000.0)>least(closes_at,now_at+interval '60 minutes') then raise exception 'pe_final_candidate_invalid';end if;
  candidate_id:=(p_candidate->>'id')::uuid;
  insert into pe_final_attempts(id,course_id,actor_id,bank_digest,number,form,state,started_at,expires_at) values(candidate_id,cid,p_actor,settings.bank_digest,(p_candidate->>'number')::integer,p_candidate,'active',now_at,to_timestamp((p_candidate->>'expiresAt')::bigint/1000.0)) returning * into current_attempt;tid:=candidate_id;
 end if;
 if op in ('begin','submit') and jsonb_array_length(pe_final_holds(cid,p_actor,settings,roster,current_attempt,pe_course_now(),false))>0 then raise exception 'pe_final_prerequisites_required';end if;
 if op in ('begin','submit') and pe_course_now()>=current_attempt.expires_at then raise exception 'pe_final_attempt_expired';end if;
 if pe_course_now()<roster.opens_at or pe_course_now()>=roster.closes_at then raise exception 'pe_final_window_closed';end if;
 now_at:=pe_course_now();
 holds:=pe_final_holds(cid,p_actor,settings,roster,current_attempt,now_at,true);
 now_at:=pe_course_now();
 if now_at<roster.opens_at or now_at>=roster.closes_at then raise exception 'pe_final_window_closed';end if;
 if p_role='instructor' and holds ? 'instructor_required' then raise exception 'pe_final_access_denied';end if;
 if op<>'snapshot' then
  actor_revision:=actor_revision+1;insert into pe_final_actor_state values(cid,p_actor,actor_revision) on conflict(course_id,actor_id) do update set revision=excluded.revision;
 end if;
 if p_role='student' then delivery:=pe_course_policy_access(p_actor,cid,'grant');if op<>'snapshot' and not(delivery->>'allowed')::boolean then raise exception 'pe_final_delivery_paused';end if;end if;
 output:=jsonb_build_object('delivery',delivery,'courseId',cid,'actorId',p_actor,'role',p_role,'revision',actor_revision,'bankDigest',settings.bank_digest,'serverAt',now_at,'closesAt',closes_at,'assignedInstructorId',roster.assigned_instructor_id,'eligibility',pe_final_eligibility(cid,p_actor,roster),'holds',holds,'attempt',current_attempt.form,'attemptState',current_attempt.state,'previousAnswers',current_attempt.answers,'grade',current_attempt.grade,'receiptId',tid,'creditEligible',false,'certificateEligible',false,'bankingEligible',false);
 if op<>'snapshot' then insert into pe_final_receipts values(cid,p_actor,rid,p_request,output);end if;
 return output;
end$$;
alter table pe_final_settings enable row level security;
alter table pe_final_bank_items enable row level security;
alter table pe_final_prerequisites enable row level security;
alter table pe_final_actor_state enable row level security;
alter table pe_final_attempts enable row level security;
alter table pe_final_receipts enable row level security;
revoke all on pe_final_settings,pe_final_bank_items,pe_final_prerequisites,pe_final_actor_state,pe_final_attempts,pe_final_receipts from public,anon,authenticated,service_role;
grant select on pe_final_settings,pe_final_bank_items to service_role;
grant update(singleton) on pe_course_settings,pe_final_settings to service_role; -- Inert true-only keys permit FOR SHARE without changing authority flags.
grant select on pe_final_prerequisites,pe_final_actor_state,pe_final_attempts to service_role;
grant update(lock_token) on pe_final_prerequisites to service_role;
grant update(revision) on pe_final_actor_state to service_role;
grant update(state,answers,grade,graded_at) on pe_final_attempts to service_role;
grant select,insert on pe_final_receipts to service_role;
grant insert on pe_final_actor_state,pe_final_attempts to service_role;
revoke all on function pe_final_eligibility(uuid,uuid,pe_course_rosters) from public,anon,authenticated;grant execute on function pe_final_eligibility(uuid,uuid,pe_course_rosters) to service_role;
revoke all on function pe_final_holds(uuid,uuid,pe_final_settings,pe_course_rosters,pe_final_attempts,timestamptz,boolean),pe_final_attempt_guard(),pe_final_command(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function pe_final_holds(uuid,uuid,pe_final_settings,pe_course_rosters,pe_final_attempts,timestamptz,boolean),pe_final_command(uuid,text,jsonb,jsonb) to service_role;
commit;
