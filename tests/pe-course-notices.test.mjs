// Instructor notices: a learner's question, written assignment or final case tells the
// assigned instructor, in the same transaction, without copying the learner's text.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {peCourseFixture,ids} from './helpers/pe-course-fixture.mjs';
import {executePeQuestion,executePeNotice,validatePeNoticeState} from '../netlify/functions/_lib/nmls-pe-question-service.mjs';
import {createPeQuestionHandler} from '../netlify/functions/_lib/nmls-pe-question-http.mjs';
import {installPeNotices} from '../public/statecourse/student/pe-course/notices.mjs';
const native=process.env.PE_COURSE_NATIVE_CI==='1';
const text='Synthetic fictional assignment text that must never appear inside a notice.';

async function fixture(t){
 const f=await peCourseFixture();t.after(()=>f.db.close());
 for(const file of ['pe-course-questions.sql','pe-course-instructor-notices.sql'])await f.db.exec(await fs.readFile(new URL('../database/drafts/'+file,import.meta.url),'utf8'));
 await f.enable();
 const rpc=async(name,args)=>{assert.ok(['pe_course_question','pe_course_notice_command'].includes(name));return f.db.transaction(async tx=>{await tx.exec('set local role service_role');return(await tx.query(`select ${name}($1,$2,$3) result`,[args.p_actor_id,args.p_role,args.p_request])).rows[0].result;});};
 const notices=(actor=ids.instructor,role='instructor')=>executePeNotice({operation:'notice-list',courseId:ids.course},actor,role,{rpc});
 const seen=seenThrough=>executePeNotice({operation:'notice-seen',courseId:ids.course,seenThrough},ids.instructor,'instructor',{rpc});
 const ask=(actor,body)=>executePeQuestion({operation:'question-send',courseId:ids.course,actorId:actor,requestId:randomUUID(),text:body},actor,'student',{rpc});
 return {...f,rpc,notices,seen,ask};
}

test('questions, assignments and final cases notify the assigned instructor; reading moves forward only',{skip:!process.env.PE_PGLITE_MODULE&&!native},async t=>{
 const f=await fixture(t);
 assert.deepEqual((await f.notices()).notices,[]);
 await f.ask(ids.a,'Synthetic question about unit 1A.');
 let s=await f.notices();assert.equal(s.unread,1);assert.equal(s.notices[0].kind,'question');assert.equal(s.notices[0].unitId,null);assert.equal(s.notices[0].learnerId,ids.a);
 // An instructor answer is not a notice to the instructor.
 await executePeQuestion({operation:'question-send',courseId:ids.course,actorId:ids.instructor,requestId:randomUUID(),text:'Synthetic answer.',learnerId:ids.a},ids.instructor,'instructor',{rpc:f.rpc});
 assert.equal((await f.notices()).notices.length,1);
 // A non-assignment unit completes without a notice; 3A and 8B notify.
 await f.completeUnit(ids.a,'1A',text);assert.equal((await f.notices()).notices.length,1);
 await f.observeTo(ids.a,'3A',(await import('../config/nmls/pe-course-definition.mjs')).PE_COURSE_UNITS.find(u=>u.unit==='3A').initialMinimumMs);
 await f.write(ids.a,'3A','submit',{text});
 await f.observeTo(ids.b,'8B',(await import('../config/nmls/pe-course-definition.mjs')).PE_COURSE_UNITS.find(u=>u.unit==='8B').initialMinimumMs);
 await f.write(ids.b,'8B','submit',{text});
 s=await f.notices();assert.deepEqual(s.notices.map(n=>[n.kind,n.unitId,n.learnerId]),[['question',null,ids.a],['assignment','3A',ids.a],['final_case','8B',ids.b]]);assert.equal(s.unread,3);
 assert.equal(JSON.stringify(s).includes(text),false,'a notice never copies the learner text');
 s=await f.seen(s.notices[1].sequence);assert.equal(s.unread,1);assert.deepEqual(s.notices.map(n=>n.unread),[false,false,true]);
 s=await f.seen(s.notices[0].sequence);assert.equal(s.unread,1,'the read mark never moves back');
 await assert.rejects(()=>f.seen(999999),/invalid_request/);
 await assert.rejects(()=>f.notices(ids.a,'student'),/access_denied/,'learners have no notices');
 await assert.rejects(()=>f.rpc('pe_course_notice_command',{p_actor_id:ids.a,p_role:'instructor',p_request:{operation:'notice-list',courseId:ids.course}}),/access_denied/,'only the assigned instructor');
 await assert.rejects(()=>f.db.query('delete from pe_course_instructor_notices'),/immutable/);
 // Break the rule once: with the event trigger gone, a submitted assignment tells nobody.
 await f.db.exec('drop trigger pe_course_events_notice on pe_course_events');
 await f.observeTo(ids.b,'3A',(await import('../config/nmls/pe-course-definition.mjs')).PE_COURSE_UNITS.find(u=>u.unit==='3A').initialMinimumMs);
 await f.write(ids.b,'3A','submit',{text});
 assert.equal((await f.notices()).notices.length,3,'without the trigger no notice is written');
});

test('notice readback is checked field by field',()=>{
 const base={schemaVersion:1,courseId:ids.course,actorId:ids.instructor,serverAt:'2026-10-01T12:00:00Z',seenThrough:1,unread:1,notices:[{sequence:1,kind:'question',unitId:null,learnerId:ids.a,createdAt:'2026-10-01T11:00:00Z',unread:false},{sequence:2,kind:'assignment',unitId:'3A',learnerId:ids.a,createdAt:'2026-10-01T11:30:00Z',unread:true}]};
 assert.equal(validatePeNoticeState(base,ids.instructor,ids.course).unread,1);
 for(const bad of [{...base,notices:[{...base.notices[0],text:'leak'}]},{...base,notices:[{...base.notices[1],kind:'peer'}]},{...base,notices:[{...base.notices[1],unread:false}]},{...base,actorId:ids.a}])
  assert.throws(()=>validatePeNoticeState(bad,ids.instructor,ids.course),/unavailable/);
});

test('the HTTP route sends notice operations to the notice command, instructor only',async()=>{
 let called=null;const rpc=async(name,args)=>{called=name;return {schemaVersion:1,courseId:ids.course,actorId:args.p_actor_id,serverAt:'2026-10-01T12:00:00Z',seenThrough:0,unread:0,notices:[]};};
 const handler=role=>createPeQuestionHandler(role,{enabled:()=>true,authenticate:async()=>({student:{id:role==='instructor'?ids.instructor:ids.a}}),rpc,sameOrigin:()=>{}});
 const post=(role,body)=>handler(role)(new Request('http://local/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
 assert.equal((await post('instructor',{operation:'notice-list',courseId:ids.course})).status,200);assert.equal(called,'pe_course_notice_command');
 called=null;assert.equal((await post('student',{operation:'notice-list',courseId:ids.course})).status,403);assert.equal(called,null);
});

test('the instructor page lists notices newest first and marks them read',{skip:!process.env.PE_JSDOM_MODULE},async()=>{
 const {JSDOM}=await import(pathToFileURL(process.env.PE_JSDOM_MODULE));const dom=new JSDOM('<section id="n"></section>');const doc=dom.window.document;
 let state={courseId:ids.course,actorId:ids.instructor,serverAt:'2026-10-01T12:00:00Z',seenThrough:0,unread:2,notices:[{sequence:1,kind:'question',unitId:null,learnerId:ids.a,createdAt:'2026-10-01T11:00:00Z',unread:true},{sequence:2,kind:'final_case',unitId:'8C',learnerId:ids.b,createdAt:'2026-10-01T11:30:00Z',unread:true}]};
 const sent=[];const fetchImpl=async(url,opts)=>{const body=JSON.parse(opts.body);sent.push(body);if(body.operation==='notice-seen')state={...state,seenThrough:body.seenThrough,unread:0,notices:state.notices.map(n=>({...n,unread:false}))};const copy=JSON.parse(JSON.stringify(state));return {ok:true,status:200,json:async()=>copy};};
 const n=installPeNotices({root:doc.getElementById('n'),courseId:ids.course,fetchImpl,doc});
 await n.refresh();
 const items=[...doc.querySelectorAll('#noticeList li')];assert.equal(items.length,2);assert.match(items[0].textContent,/^New · Final case recorded in unit 8C/);assert.match(doc.getElementById('noticeStatus').textContent,/2 new/);
 doc.getElementById('noticeSeen').click();await new Promise(r=>setTimeout(r,10));
 assert.deepEqual(sent.at(-1),{operation:'notice-seen',courseId:ids.course,seenThrough:2});assert.equal(doc.getElementById('noticeStatus').textContent,'Nothing new.');
});
