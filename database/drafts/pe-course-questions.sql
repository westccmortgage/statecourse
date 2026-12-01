-- DRAFT LOCAL ONLY. Not applied to a connected database or migration registry.
-- "Ask your instructor": a private written thread between one learner and the assigned
-- instructor of one PE course roster. A learner sees only their own thread; the
-- instructor sees every thread of the roster. Learners never see each other.
-- Prerequisite: pe-course-workbench.sql (rosters, roster members, readiness, clock).
-- A question or an answer is a conversation record only. It never awards observed
-- time, teaching evidence, credit, a certificate or banking.
begin;
create table pe_course_questions (
 sequence bigserial primary key,
 course_id uuid not null references pe_course_rosters(id),
 learner_id uuid not null references students(id),
 actor_id uuid not null references students(id),
 role text not null check(role in ('student','instructor')),
 request_id uuid not null,
 body text not null check(length(btrim(body)) between 1 and 4000),
 sent_at timestamptz not null,
 check(role<>'student' or actor_id=learner_id),
 unique(course_id,actor_id,request_id)
);
create index pe_course_questions_thread on pe_course_questions(course_id,learner_id,sequence);
create trigger pe_course_questions_immutable before update or delete on pe_course_questions for each row execute function pe_course_immutable();

create function pe_course_question(p_actor_id uuid,p_role text,p_request jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare r pe_course_rosters; cid uuid; rid uuid; learner uuid; op text; body_text text;
 prior pe_course_questions; now_at timestamptz:=pe_course_now(); messages jsonb;
begin
 if jsonb_typeof(p_request)<>'object' or p_role not in ('student','instructor') then raise exception 'pe_course_invalid_request'; end if;
 op:=p_request->>'operation';
 if op not in ('question-list','question-send') then raise exception 'pe_course_invalid_request'; end if;
 begin cid:=(p_request->>'courseId')::uuid; exception when others then raise exception 'pe_course_invalid_request'; end;
 if not exists(select 1 from pe_course_settings where singleton and enabled) then raise exception 'pe_course_disabled'; end if;
 select * into r from pe_course_rosters where id=cid for share;
 if not found or not r.enabled then raise exception 'pe_course_access_denied'; end if;
 perform 1 from pe_course_roster_members m join students s on s.id=m.actor_id
  where m.course_id=cid and m.actor_id=p_actor_id and m.role=p_role and m.active and s.account_status='active' for share of m,s;
 if not found then raise exception 'pe_course_access_denied'; end if;
 if p_role='instructor' then
  if r.assigned_instructor_id<>p_actor_id or not exists(select 1 from current_staff_actor_bindings where auth_user_id=p_actor_id and actor_role='instructor' and scope_state is null and binding_status='active' and (effective_at is null or effective_at<=now_at) and (expires_at is null or expires_at>now_at)) then raise exception 'pe_course_access_denied'; end if;
 else
  perform pe_course_assert_ready(p_actor_id,cid);
 end if;
 if now_at<r.opens_at or now_at>=r.closes_at then raise exception 'pe_course_window_closed'; end if;

 if op='question-send' then
  begin rid:=(p_request->>'requestId')::uuid; exception when others then raise exception 'pe_course_invalid_request'; end;
  body_text:=p_request->>'text';
  if rid is null or body_text is null or length(btrim(body_text)) not between 1 and 4000 then raise exception 'pe_course_invalid_request'; end if;
  if p_role='student' then
   if p_request ? 'learnerId' then raise exception 'pe_course_invalid_request'; end if;
   learner:=p_actor_id;
  else
   begin learner:=(p_request->>'learnerId')::uuid; exception when others then raise exception 'pe_course_invalid_request'; end;
   if learner is null or not exists(select 1 from pe_course_roster_members where course_id=cid and actor_id=learner and role='student') then raise exception 'pe_course_access_denied'; end if;
  end if;
  select * into prior from pe_course_questions where course_id=cid and actor_id=p_actor_id and request_id=rid;
  if found then
   if prior.body<>btrim(body_text) or prior.learner_id<>learner then raise exception 'pe_course_idempotency_conflict'; end if;
  else
   insert into pe_course_questions(course_id,learner_id,actor_id,role,request_id,body,sent_at) values(cid,learner,p_actor_id,p_role,rid,btrim(body_text),now_at);
  end if;
 end if;

 select coalesce(jsonb_agg(jsonb_build_object('sequence',x.sequence,'learnerId',x.learner_id,'actorId',x.actor_id,'role',x.role,'text',x.body,'sentAt',x.sent_at) order by x.sequence),'[]'::jsonb)
  into messages from (select * from pe_course_questions q where q.course_id=cid and (p_role='instructor' or q.learner_id=p_actor_id) order by q.sequence desc limit 500) x;
 return jsonb_build_object('schemaVersion',1,'courseId',cid,'actorId',p_actor_id,'role',p_role,'serverAt',now_at,
  'messages',messages,'creditEligible',false,'certificateEligible',false,'bankingEligible',false);
end$$;

alter table pe_course_questions enable row level security;
revoke all on pe_course_questions from public,anon,authenticated,service_role;
grant select,insert on pe_course_questions to service_role;
grant usage,select on sequence pe_course_questions_sequence_seq to service_role;
revoke all on function pe_course_question(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function pe_course_question(uuid,text,jsonb) to service_role;
commit;
