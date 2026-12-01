-- DRAFT LOCAL ONLY. Not applied to a connected database or migration registry.
-- Live (synchronous) text room for one PE course roster. The LMS list for online
-- instructor-led courses asks for real-time conversation between instructor and
-- students in addition to threaded conversation; the teaching workbench covers the
-- threaded exchange, this file covers the live one.
-- Prerequisite: pe-course-workbench.sql (rosters, roster members, readiness, clock).
-- A message is a conversation record only. It never awards observed time, teaching
-- evidence, credit, a certificate or banking.
begin;
create table pe_course_live_messages (
 sequence bigserial primary key,
 course_id uuid not null references pe_course_rosters(id),
 actor_id uuid not null references students(id),
 role text not null check(role in ('student','instructor')),
 request_id uuid not null,
 body text not null check(length(btrim(body)) between 1 and 2000),
 sent_at timestamptz not null,
 unique(course_id,actor_id,request_id)
);
create index pe_course_live_messages_scope on pe_course_live_messages(course_id,sequence);
create trigger pe_course_live_messages_immutable before update or delete on pe_course_live_messages for each row execute function pe_course_immutable();
create table pe_course_live_presence (
 course_id uuid not null references pe_course_rosters(id),
 actor_id uuid not null references students(id),
 role text not null check(role in ('student','instructor')),
 last_seen_at timestamptz not null,
 primary key(course_id,actor_id)
);

create function pe_course_live(p_actor_id uuid,p_role text,p_request jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare r pe_course_rosters; cid uuid; rid uuid; op text; body_text text; after_sequence bigint:=0;
 prior pe_course_live_messages; now_at timestamptz:=pe_course_now(); messages jsonb; present jsonb;
begin
 if jsonb_typeof(p_request)<>'object' or p_role not in ('student','instructor') then raise exception 'pe_course_invalid_request'; end if;
 op:=p_request->>'operation';
 if op not in ('live-poll','live-send') then raise exception 'pe_course_invalid_request'; end if;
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
  -- The same readiness the first instructional grant requires: roster, identity, ROCS.
  perform pe_course_assert_ready(p_actor_id,cid);
 end if;
 if now_at<r.opens_at or now_at>=r.closes_at then raise exception 'pe_course_window_closed'; end if;

 if op='live-send' then
  begin rid:=(p_request->>'requestId')::uuid; exception when others then raise exception 'pe_course_invalid_request'; end;
  body_text:=p_request->>'text';
  if rid is null or body_text is null or length(btrim(body_text)) not between 1 and 2000 then raise exception 'pe_course_invalid_request'; end if;
  select * into prior from pe_course_live_messages where course_id=cid and actor_id=p_actor_id and request_id=rid;
  if found then
   if prior.body<>btrim(body_text) then raise exception 'pe_course_idempotency_conflict'; end if;
  else
   insert into pe_course_live_messages(course_id,actor_id,role,request_id,body,sent_at) values(cid,p_actor_id,p_role,rid,btrim(body_text),now_at);
  end if;
 end if;
 begin after_sequence:=coalesce((p_request->>'after')::bigint,0); exception when others then raise exception 'pe_course_invalid_request'; end;
 if after_sequence<0 then raise exception 'pe_course_invalid_request'; end if;

 insert into pe_course_live_presence(course_id,actor_id,role,last_seen_at) values(cid,p_actor_id,p_role,now_at)
  on conflict(course_id,actor_id) do update set role=excluded.role,last_seen_at=excluded.last_seen_at;

 select coalesce(jsonb_agg(jsonb_build_object('sequence',x.sequence,'actorId',x.actor_id,'role',x.role,'text',x.body,'sentAt',x.sent_at) order by x.sequence),'[]'::jsonb)
  into messages from (select * from pe_course_live_messages where course_id=cid and sequence>after_sequence order by sequence limit 200) x;
 select coalesce(jsonb_agg(jsonb_build_object('actorId',p.actor_id,'role',p.role) order by p.role,p.actor_id),'[]'::jsonb)
  into present from pe_course_live_presence p join pe_course_roster_members m on m.course_id=p.course_id and m.actor_id=p.actor_id and m.active
  where p.course_id=cid and p.last_seen_at>now_at-interval '45 seconds';
 return jsonb_build_object('schemaVersion',1,'courseId',cid,'actorId',p_actor_id,'role',p_role,'serverAt',now_at,
  'messages',messages,'present',present,'creditEligible',false,'certificateEligible',false,'bankingEligible',false);
end$$;

alter table pe_course_live_messages enable row level security;
alter table pe_course_live_presence enable row level security;
revoke all on pe_course_live_messages,pe_course_live_presence from public,anon,authenticated,service_role;
grant select,insert on pe_course_live_messages to service_role;
grant select,insert,update on pe_course_live_presence to service_role;
grant usage,select on sequence pe_course_live_messages_sequence_seq to service_role;
revoke all on function pe_course_live(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function pe_course_live(uuid,text,jsonb) to service_role;
commit;
