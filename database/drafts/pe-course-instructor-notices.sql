-- DRAFT LOCAL ONLY. Not applied to a connected database or migration registry.
-- Instructor notices (reading-first model, owner decision 2026-12-01): the assigned
-- instructor of a PE roster is told when a learner asks a question, hands in a written
-- assignment (3A, 4B, 5A, 6B, 7B) or records a final case (8B, 8C).
-- A notice is written in the same transaction as the learner's record, so none is lost and
-- none exists for a record that did not commit. It carries no learner text: only what
-- happened, where and when. The instructor reads the work itself on the course page.
-- Delivery here is in-app (a list on the instructor's course page). Email or text delivery
-- is not built: the channel and address are an owner decision.
-- Prerequisites, in order: pe-course-workbench.sql, pe-course-questions.sql.
begin;
create table pe_course_instructor_notices (
 sequence bigserial primary key,
 course_id uuid not null references pe_course_rosters(id),
 instructor_id uuid not null references students(id),
 learner_id uuid not null references students(id),
 kind text not null check(kind in ('question','assignment','final_case')),
 unit_id text check(unit_id is null or unit_id ~ '^[1-8][A-E]$'),
 source_ref text not null,
 created_at timestamptz not null,
 check((kind='question')=(unit_id is null)),
 unique(kind,source_ref)
);
create index pe_course_instructor_notices_inbox on pe_course_instructor_notices(course_id,instructor_id,sequence);
create trigger pe_course_instructor_notices_immutable before update or delete on pe_course_instructor_notices for each row execute function pe_course_immutable();
-- How far the instructor has read, per roster. Only ever moves forward.
create table pe_course_instructor_notice_reads (
 course_id uuid not null references pe_course_rosters(id),
 instructor_id uuid not null references students(id),
 seen_through bigint not null check(seen_through>=0),
 updated_at timestamptz not null,
 primary key(course_id,instructor_id)
);

create function pe_course_notice_from_question() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if new.role='student' then
  insert into pe_course_instructor_notices(course_id,instructor_id,learner_id,kind,unit_id,source_ref,created_at)
   select new.course_id,r.assigned_instructor_id,new.learner_id,'question',null,'question:'||new.sequence,new.sent_at from pe_course_rosters r where r.id=new.course_id;
 end if;
 return new;
end$$;
create trigger pe_course_questions_notice after insert on pe_course_questions for each row execute function pe_course_notice_from_question();

create function pe_course_notice_from_event() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare c pe_course_cohorts;
begin
 if new.kind='submit' then
  select * into c from pe_course_cohorts where id=new.cohort_id;
  if pe_course_assignment_unit(c.unit_id) or pe_course_case_unit(c.unit_id) then
   insert into pe_course_instructor_notices(course_id,instructor_id,learner_id,kind,unit_id,source_ref,created_at)
    select c.course_id,r.assigned_instructor_id,new.actor_id,case when pe_course_case_unit(c.unit_id) then 'final_case' else 'assignment' end,c.unit_id,'event:'||new.id,new.occurred_at
    from pe_course_rosters r where r.id=c.course_id;
  end if;
 end if;
 return new;
end$$;
create trigger pe_course_events_notice after insert on pe_course_events for each row execute function pe_course_notice_from_event();

-- Instructor only: 'notice-list' returns the newest 200 notices and the unread count;
-- 'notice-seen' moves the read mark forward to a sequence the instructor was shown.
create function pe_course_notice_command(p_actor_id uuid,p_role text,p_request jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare r pe_course_rosters; cid uuid; op text; now_at timestamptz:=pe_course_now(); seen bigint; target bigint; notices jsonb; unread integer;
begin
 if jsonb_typeof(p_request)<>'object' or p_role<>'instructor' then raise exception 'pe_course_access_denied'; end if;
 op:=p_request->>'operation';
 if op not in ('notice-list','notice-seen') then raise exception 'pe_course_invalid_request'; end if;
 if (select count(*) from jsonb_object_keys(p_request))<>(case when op='notice-list' then 2 else 3 end) then raise exception 'pe_course_invalid_request'; end if;
 begin cid:=(p_request->>'courseId')::uuid; exception when others then raise exception 'pe_course_invalid_request'; end;
 if cid is null then raise exception 'pe_course_invalid_request'; end if;
 if not exists(select 1 from pe_course_settings where singleton and enabled) then raise exception 'pe_course_disabled'; end if;
 select * into r from pe_course_rosters where id=cid for share;
 if not found or not r.enabled or r.assigned_instructor_id<>p_actor_id then raise exception 'pe_course_access_denied'; end if;
 perform 1 from pe_course_roster_members m join students s on s.id=m.actor_id
  where m.course_id=cid and m.actor_id=p_actor_id and m.role='instructor' and m.active and s.account_status='active' for share of m,s;
 if not found or not exists(select 1 from current_staff_actor_bindings where auth_user_id=p_actor_id and actor_role='instructor' and scope_state is null and binding_status='active' and (effective_at is null or effective_at<=now_at) and (expires_at is null or expires_at>now_at)) then raise exception 'pe_course_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended('pe-notice:'||cid::text||':'||p_actor_id::text,0));
 select seen_through into seen from pe_course_instructor_notice_reads where course_id=cid and instructor_id=p_actor_id;
 seen:=coalesce(seen,0);
 if op='notice-seen' then
  if jsonb_typeof(p_request->'seenThrough')<>'number' or (p_request->>'seenThrough')!~'^(0|[1-9][0-9]{0,17})$' then raise exception 'pe_course_invalid_request'; end if;
  target:=(p_request->>'seenThrough')::bigint;
  if target>0 and not exists(select 1 from pe_course_instructor_notices where sequence=target and course_id=cid and instructor_id=p_actor_id) then raise exception 'pe_course_invalid_request'; end if;
  if target>seen then
   insert into pe_course_instructor_notice_reads values(cid,p_actor_id,target,now_at) on conflict(course_id,instructor_id) do update set seen_through=excluded.seen_through,updated_at=excluded.updated_at;
   seen:=target;
  end if;
 end if;
 select count(*) into unread from pe_course_instructor_notices where course_id=cid and instructor_id=p_actor_id and sequence>seen;
 select coalesce(jsonb_agg(jsonb_build_object('sequence',x.sequence,'kind',x.kind,'unitId',x.unit_id,'learnerId',x.learner_id,'createdAt',x.created_at,'unread',x.sequence>seen) order by x.sequence),'[]'::jsonb)
  into notices from (select * from pe_course_instructor_notices where course_id=cid and instructor_id=p_actor_id order by sequence desc limit 200) x;
 return jsonb_build_object('schemaVersion',1,'courseId',cid,'actorId',p_actor_id,'serverAt',now_at,'seenThrough',seen,'unread',unread,'notices',notices);
end$$;

alter table pe_course_instructor_notices enable row level security;
alter table pe_course_instructor_notice_reads enable row level security;
revoke all on pe_course_instructor_notices,pe_course_instructor_notice_reads from public,anon,authenticated,service_role;
grant select,insert on pe_course_instructor_notices to service_role;
grant usage,select on sequence pe_course_instructor_notices_sequence_seq to service_role;
grant select,insert,update(seen_through,updated_at) on pe_course_instructor_notice_reads to service_role;
revoke all on function pe_course_notice_from_question(),pe_course_notice_from_event(),pe_course_notice_command(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function pe_course_notice_command(uuid,text,jsonb) to service_role;
commit;
