import test from 'node:test';
import assert from 'node:assert/strict';
import {peCourseFixture,ids} from './helpers/pe-course-fixture.mjs';
import {PE_COURSE_UNITS,PE_COURSE_DEFINITION} from '../config/nmls/pe-course-definition.mjs';
import {createPeCourseHandler} from '../netlify/functions/_lib/nmls-pe-course-http.mjs';
import {PE_DELIVERY_RULES} from '../config/nmls/pe-delivery-model.mjs';
const text='Synthetic source-grounded analysis identifying the evidence, unresolved issue and next responsible owner.';
test('25-unit NONCREDIT course teaching lifecycle and scoped timing export',{skip:!process.env.PE_PGLITE_MODULE&&process.env.PE_COURSE_NATIVE_CI!=='1'},async t=>{
 const f=await peCourseFixture();t.after(()=>f.db.close());
 await t.test('default disabled, no paid or credit capability',async()=>{await assert.rejects(()=>f.state(ids.a,'1A'),/pe_course_disabled/);assert.equal(PE_COURSE_DEFINITION.creditEligible,false);});
 await f.enable();
 await t.test('empty course lists all25 units and planned categories but no measured minutes',async()=>{
  const s=await f.call(ids.a,f.request('course-snapshot'));assert.equal(s.units.length,25);assert.equal(s.progress.observedMs,0);assert.equal(s.progress.plannedMs,60000000);assert.equal(s.progress.allTeachingEvidenceRecorded,false);
  assert.deepEqual(Object.fromEntries(Object.entries(s.progress.categories).map(([k,v])=>[k,v.plannedMs/60000])),{federal_law:150,ethics:150,nontraditional:100,elective:600});
 });
 await t.test('root roster revocation denies every unit and exports',async()=>{
  await f.db.query('update pe_course_roster_members set active=false where actor_id=$1',[ids.a]);
  await assert.rejects(()=>f.state(ids.a,'1A'),/pe_course_access_denied/);await assert.rejects(()=>f.call(ids.a,f.request('course-export')),/pe_course_access_denied/);
  await f.db.query('update pe_course_roster_members set active=true where actor_id=$1',[ids.a]);
 });
 await t.test('written work exists only in the five assignment units, and nothing completes early',async()=>{
  assert.deepEqual([...PE_DELIVERY_RULES.instructorReviewedAssignmentUnits],['3A','4B','5A','6B','7B']);
  await assert.rejects(()=>f.write(ids.a,'3A','submit',{text}),/pe_course_observation_required/);
  await assert.rejects(()=>f.write(ids.a,'1A','submit',{text}),/pe_course_not_assignment_unit/);
  await assert.rejects(()=>f.write(ids.a,'1A','complete'),/pe_course_observation_required/);
  await assert.rejects(()=>f.write(ids.a,'1A','feedback',{text,targetId:ids.forged}),/pe_course_invalid_request/);
  for(const retired of ['peer','revise'])await assert.rejects(()=>f.write(ids.a,'1A',retired,{text,targetId:ids.forged}),/pe_course_invalid_request/,`${retired} is no longer an operation`);
  for(const retired of ['peer','revise'])await assert.rejects(()=>f.rpc('pe_course_dispatch',{p_actor_id:ids.a,p_role:'student',p_request:{operation:retired,courseId:ids.course,unitId:'1A'}}),/pe_course_invalid_request/,`the database refuses ${retired} too`);
 });
 await t.test('HTTP uses authenticated actor and fails closed when disabled',async()=>{
  const make=(enabled,actor=ids.a)=>createPeCourseHandler('student',{enabled:()=>enabled,authenticate:async()=>({student:{id:actor}}),rpc:f.rpc,sameOrigin:()=>{}});
  const req=body=>new Request('http://local/api/student/pe-course',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await make(false)(req(f.request('course-snapshot')))).status,404);
  const r=await make(true)(req(f.request('course-snapshot')));assert.equal(r.status,200);assert.equal((await r.json()).units.length,25);
  const denied=await make(true,ids.forged)(req(f.request('course-snapshot')));assert.equal(denied.status,403);
 });
 await t.test('two learners complete all 25 units; only the five assignments involve the instructor, and learners never see each other',async()=>{
  for(const unit of PE_COURSE_UNITS){
   const assignment=PE_DELIVERY_RULES.instructorReviewedAssignmentUnits.includes(unit.unit);
   const finalCase=PE_DELIVERY_RULES.finalCaseUnits.includes(unit.unit);
   for(const actor of [ids.a,ids.b]){
    if(finalCase){
     await f.observeTo(actor,unit.unit,unit.initialMinimumMs);assert.equal((await f.state(actor,unit.unit)).stage,'initial-submission');
     const submitted=await f.write(actor,unit.unit,'submit',{text});assert.notEqual(submitted.stage,'awaiting-instructor','a final case waits for nobody');
     await assert.rejects(()=>f.write(ids.instructor,unit.unit,'feedback',{targetId:submitted.receiptId,text}),/pe_course_not_assignment_unit/);
     await f.passSectionChecks(actor,unit.unit);await f.observeTo(actor,unit.unit,unit.plannedMs);
     const done=await f.write(actor,unit.unit,'complete');assert.equal(done.stage,'complete');assert.deepEqual(done.evidence.at(-1).body,{initialId:submitted.receiptId});
     continue;
    }
    if(!assignment){
     assert.equal((await f.state(actor,unit.unit)).stage,'observe');
     await assert.rejects(()=>f.write(actor,unit.unit,'submit',{text}),/pe_course_not_assignment_unit/,'no writing outside assignment and final-case units');
     await f.observeTo(actor,unit.unit,unit.plannedMs);assert.equal((await f.state(actor,unit.unit)).stage,'ready-to-complete');
     await assert.rejects(()=>f.write(actor,unit.unit,'complete'),/pe_course_checks_required/,'time alone does not finish a unit with unanswered section checks');
     await f.passSectionChecks(actor,unit.unit);
     const done=await f.write(actor,unit.unit,'complete');assert.equal(done.stage,'complete');assert.deepEqual(done.evidence.at(-1).body,{});
     await assert.rejects(()=>f.write(actor,unit.unit,'complete'),/pe_course_already_recorded/);
     continue;
    }
    await f.observeTo(actor,unit.unit,unit.initialMinimumMs);assert.equal((await f.state(actor,unit.unit)).stage,'initial-submission');
    const submitted=await f.write(actor,unit.unit,'submit',{text});assert.equal(submitted.stage,'awaiting-instructor');
    await f.observeTo(actor,unit.unit,unit.plannedMs);
    assert.equal((await f.state(actor,unit.unit)).stage,'awaiting-instructor','time alone does not finish an assignment unit');
    await assert.rejects(()=>f.write(actor,unit.unit,'complete'),/pe_course_feedback_required/);
    await assert.rejects(()=>f.write(actor===ids.a?ids.b:ids.a,unit.unit,'feedback',{targetId:submitted.receiptId,text}),/pe_course_invalid_request/,'a learner cannot review');
    const feedback=await f.write(ids.instructor,unit.unit,'feedback',{targetId:submitted.receiptId,text});
    await assert.rejects(()=>f.write(ids.instructor,unit.unit,'feedback',{targetId:submitted.receiptId,text}),/pe_course_already_recorded/);
    assert.equal((await f.state(actor,unit.unit)).stage,'ready-to-complete');
    await f.passSectionChecks(actor,unit.unit);
    const done=await f.write(actor,unit.unit,'complete');assert.equal(done.stage,'complete');
    assert.deepEqual(done.evidence.at(-1).body,{initialId:submitted.receiptId,feedbackId:feedback.receiptId});
    assert.deepEqual(done.evidence.filter(e=>e.kind!=='observe').map(e=>e.kind),['submit','feedback','complete']);
   }
  }
 });
 await t.test('an assignment cannot be completed without submitting it',async()=>{
  const g=await peCourseFixture();t.after(()=>g.db.close());await g.enable();
  await g.observeTo(ids.a,'3A',PE_COURSE_UNITS.find(u=>u.unit==='3A').plannedMs);await g.passSectionChecks(ids.a,'3A');
  await assert.rejects(()=>g.write(ids.a,'3A','complete'),/pe_course_assignment_required/);
  await g.advance(21000);await g.observeTo(ids.a,'8B',PE_COURSE_UNITS.find(u=>u.unit==='8B').plannedMs);await g.passSectionChecks(ids.a,'8B');
  await assert.rejects(()=>g.write(ids.a,'8B','complete'),/pe_course_assignment_required/,'a final case needs the written case response');
 });
 await t.test('full course record never opens protected final or enables credit, and holds no other learner\'s work',async()=>{
  const a=await f.call(ids.a,f.request('course-export'));
  assert.equal(a.progress.completedUnits,25);assert.equal(a.progress.allTeachingEvidenceRecorded,true);assert.equal(a.progress.observedMs,60000000);
  assert.equal(a.protectedFinalAvailable,false);assert.equal(a.progress.protectedFinal.available,false);assert.equal(a.creditEligible,false);assert.equal(a.certificateEligible,false);assert.equal(a.bankingEligible,false);assert.equal(a.durationValidated,false);
  for(const unit of a.units){assert.equal(unit.evidence.some(e=>e.actorId===ids.b),false,'nothing written or done by the other learner is returned');assert.equal(unit.evidence.filter(e=>e.actorId===ids.a&&e.kind==='observe').reduce((n,e)=>n+e.body.observedMs,0),unit.observedMs);}
  assert.equal(a.units.filter(u=>u.evidence.some(e=>e.kind==='feedback')).length,5);
  const staff=await f.call(ids.instructor,f.request('course-export'));assert.equal(staff.units.filter(u=>u.evidence.some(e=>e.actorId===ids.b&&e.kind==='complete')).length,25);
  assert.equal(staff.units.filter(u=>u.evidence.some(e=>e.kind==='submit')).length,7,'five assignments and two final cases');
 });
 await t.test('root content cannot change after evidence; revocation still denies completed course',async()=>{
  await assert.rejects(()=>f.db.query("update pe_course_rosters set content_hash=repeat('0',64)"),/pe_course_cohort_evidence_pinned/);
  await f.db.query("update students set account_status='locked' where id=$1",[ids.a]);await assert.rejects(()=>f.call(ids.a,f.request('course-export')),/pe_course_access_denied/);
 });
});
