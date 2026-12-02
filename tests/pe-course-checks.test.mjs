// Section checks and module quizzes (reading-first model, owner decision 2026-12-01).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PE_COURSE_CHECK_ITEMS,PE_COURSE_CHECKS_DIGEST,PE_FOUNDATIONS_UNIT_MAPPING_STATUS,sectionChecksFor,quizItemsFor,quizRequiredCorrect,projectCheckItem,validatePeCourseChecks} from '../config/nmls/pe-course-checks.mjs';
import {renderPeCourseCheckItemsSql} from '../scripts/build-pe-course-check-items.mjs';
import {PE_COURSE_UNITS} from '../config/nmls/pe-course-definition.mjs';
import {TOPIC_QUIZZES} from '../config/pe-foundations-practice.mjs';
import {peCourseFixture,ids} from './helpers/pe-course-fixture.mjs';

test('check items come only from the reviewed public formative banks, never the protected final',()=>{
 const reviewed=new Map(Object.values(TOPIC_QUIZZES).flat().map(i=>[i.id,i]));
 assert.equal(PE_COURSE_CHECK_ITEMS.length,100);
 for(const item of PE_COURSE_CHECK_ITEMS){const source=reviewed.get(item.id);assert.ok(source,`${item.id} is a reviewed formative item`);assert.equal(item.prompt,source.prompt);assert.equal(item.rationale,source.rationale);assert.deepEqual(item.choices.map(c=>c.text),source.choices);}
 const finalIds=new Set(JSON.parse(fs.readFileSync(new URL('../config/nmls/pe-final/bank-candidate.json',import.meta.url),'utf8')).items.map(i=>i.id));
 assert.equal(PE_COURSE_CHECK_ITEMS.filter(i=>finalIds.has(i.id)).length,0);
 for(const unit of PE_COURSE_UNITS)assert.ok(sectionChecksFor(unit.unit).length>=1,`${unit.unit} has a section check`);
 for(const m of new Set(PE_COURSE_UNITS.map(u=>u.module)))assert.ok(quizItemsFor(m).length>=4,`${m} quiz`);
 assert.equal(new Set(PE_COURSE_CHECK_ITEMS.map(i=>i.id)).size,100,'no quiz item repeats a section check');
 assert.equal(PE_FOUNDATIONS_UNIT_MAPPING_STATUS,'editorial_mapping_pending_sme_confirmation');
 assert.deepEqual(validatePeCourseChecks(),[]);
 // Break the rule once: a protected final item or a unit without a check is reported.
 assert.ok(validatePeCourseChecks([...PE_COURSE_CHECK_ITEMS.slice(1),{...PE_COURSE_CHECK_ITEMS[0],id:'PE-FIN-01'}]).includes('protected_final_item_used'));
 assert.ok(validatePeCourseChecks(PE_COURSE_CHECK_ITEMS.filter(i=>i.unit!=='1A')).some(p=>p.startsWith('unit_without_section_check:1A')));
 assert.equal(quizRequiredCorrect(4),3);assert.equal(quizRequiredCorrect(9),7);assert.equal(quizRequiredCorrect(10),7);
 const projected=projectCheckItem(PE_COURSE_CHECK_ITEMS[0]);for(const key of ['correctChoice','rationale','sources','choiceFeedback'])assert.equal(Object.hasOwn(projected,key),false,key);
});

test('generated answer-key SQL is in sync with the config and holds no question text',()=>{
 const file=fs.readFileSync(new URL('../database/drafts/pe-course-check-items.sql',import.meta.url),'utf8');
 assert.equal(file,renderPeCourseCheckItemsSql(),'run node scripts/build-pe-course-check-items.mjs');
 assert.ok(file.includes(PE_COURSE_CHECKS_DIGEST));
 for(const item of PE_COURSE_CHECK_ITEMS.slice(0,10))assert.equal(file.includes(item.prompt.slice(0,40)),false);
});

test('section checks and module quizzes are graded on the server',{skip:!process.env.PE_PGLITE_MODULE&&process.env.PE_COURSE_NATIVE_CI!=='1'},async t=>{
 const f=await peCourseFixture();t.after(()=>f.db.close());await f.enable();
 const text='Synthetic written work naming the record, the missing fact and the next supported step.';
 const [first,second]=sectionChecksFor('1A');const wrong=item=>['A','B','C','D'].find(c=>c!==item.correctChoice);
 await t.test('unanswered checks show no key, rationale or sources',async()=>{
  const s=await f.call(ids.a,f.request('checks-snapshot'));
  const items=s.sections.filter(i=>i.unit==='1A');assert.equal(items.length,sectionChecksFor('1A').length);
  for(const item of items){assert.equal(item.passed,false);for(const key of ['correctChoice','rationale','sources'])assert.equal(Object.hasOwn(item,key),false);}
  assert.equal(JSON.stringify(s).includes(first.rationale),false);
 });
 await t.test('a wrong answer explains the chosen option only; a right one opens the rationale; no second record after a pass',async()=>{
  const missed=await f.checks(ids.a,'check-answer',{unitId:'1A',itemId:first.id,choice:wrong(first)});
  assert.equal(missed.outcome.correct,false);assert.equal(missed.outcome.rationale,null);assert.equal(missed.outcome.sources,null);
  assert.equal(missed.sections.find(i=>i.id===first.id).passed,false);
  const hit=await f.checks(ids.a,'check-answer',{unitId:'1A',itemId:first.id,choice:first.correctChoice});
  assert.equal(hit.outcome.correct,true);assert.equal(hit.outcome.rationale,first.rationale);assert.equal(hit.sections.find(i=>i.id===first.id).passed,true);
  await assert.rejects(()=>f.checks(ids.a,'check-answer',{unitId:'1A',itemId:first.id,choice:first.correctChoice}),/pe_course_already_recorded/);
  await assert.rejects(()=>f.checks(ids.a,'check-answer',{unitId:'1B',itemId:first.id,choice:'A'}),/invalid|access|not_found/,'an item is answered only in its own unit');
  const other=await f.call(ids.b,f.request('checks-snapshot'));assert.equal(other.sections.find(i=>i.id===first.id).passed,false,'another learner never sees this answer');
  await assert.rejects(()=>f.call(ids.instructor,f.request('check-answer',{actorId:ids.instructor,requestId:randomUUID(),unitId:'1A',itemId:first.id,choice:'A'})),/./,'the instructor does not answer checks');
 });
 await t.test('a unit does not complete until every section check is answered correctly',async()=>{
  const unit=PE_COURSE_UNITS.find(u=>u.unit==='1A');await f.observeTo(ids.a,'1A',unit.plannedMs);
  if(second)await assert.rejects(()=>f.write(ids.a,'1A','complete'),/pe_course_checks_required/);
  await f.passSectionChecks(ids.a,'1A');
  await f.write(ids.a,'1A','complete');
  // 1B: study time met, no check answered yet, so completion is refused until they are.
  await f.observeTo(ids.a,'1B',PE_COURSE_UNITS.find(u=>u.unit==='1B').plannedMs);
  await assert.rejects(()=>f.write(ids.a,'1B','complete'),/pe_course_checks_required/);
  await f.passSectionChecks(ids.a,'1B');await f.write(ids.a,'1B','complete');
 });
 await t.test('the module quiz opens only when every unit of the module is complete',async()=>{
  await assert.rejects(()=>f.passQuiz(ids.a,'PE01'),/pe_course_module_incomplete/);
  await f.completeUnit(ids.a,'1C',text);
  const items=quizItemsFor('PE01');
  await assert.rejects(()=>f.checks(ids.a,'quiz-submit',{moduleId:'PE01',answers:Object.fromEntries(items.slice(1).map(i=>[i.id,'A']))}),/invalid_answers|invalid_request/,'every question must be answered');
  await assert.rejects(()=>f.checks(ids.a,'quiz-submit',{moduleId:'PE01',answers:{...Object.fromEntries(items.slice(1).map(i=>[i.id,'A'])),[sectionChecksFor('1A')[0].id]:'A'}}),/invalid_answers|invalid_request/,'section-check items are not quiz answers');
 });
 await t.test('a failed quiz gives the score only; a pass at 70 percent opens the rationales; retakes allowed',async()=>{
  const items=quizItemsFor('PE01'),required=quizRequiredCorrect(items.length);
  const failed=await f.passQuiz(ids.a,'PE01',required-1);
  assert.equal(failed.outcome.passed,false);assert.equal(failed.outcome.correct,required-1);assert.equal(failed.outcome.rationales,null);
  for(const item of items)assert.equal(JSON.stringify(failed).includes(item.rationale),false);
  assert.equal(failed.modules.find(m=>m.module==='PE01').passed,false);
  const passed=await f.passQuiz(ids.a,'PE01',required);
  assert.equal(passed.outcome.passed,true);assert.equal(Object.keys(passed.outcome.rationales).length,items.length);
  const s=passed.modules.find(m=>m.module==='PE01');assert.equal(s.passed,true);assert.equal(s.attempts,2);
  const row=(await f.db.query("select count(*)::int n from pe_course_quiz_attempts where actor_id=$1 and module_id='PE01' and passed",[ids.a])).rows[0];assert.equal(row.n,1);
  await assert.rejects(()=>f.db.query("update pe_course_quiz_attempts set passed=true where actor_id=$1",[ids.a]),/immutable|check|violates/);
 });
});

test('retired peer and revision prompt texts are never sent to the page',{skip:!process.env.PE_PGLITE_MODULE&&process.env.PE_COURSE_NATIVE_CI!=='1'},async t=>{
 const f=await peCourseFixture();t.after(()=>f.db.close());await f.enable();await f.ensurePolicy(ids.a);
 const unit=PE_COURSE_UNITS.find(u=>u.unit==='3A');assert.ok(unit.peer&&unit.revision,'the source still holds them');
 for(const actor of [ids.a,ids.instructor]){
  const s=await f.state(actor,'3A');for(const key of ['peer','revision','evidence'])assert.equal(Object.hasOwn(s.unit,key),false,key);
  const body=JSON.stringify(s);assert.equal(body.includes(unit.peer),false);assert.equal(body.includes(unit.revision),false);
  const course=await f.call(actor,f.request('course-snapshot'));assert.equal(JSON.stringify(course).includes(unit.peer),false);
 }
});
