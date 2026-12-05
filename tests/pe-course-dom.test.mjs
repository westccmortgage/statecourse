import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {peCourseFixture,ids} from './helpers/pe-course-fixture.mjs';
import {PE_COURSE_UNITS} from '../config/nmls/pe-course-definition.mjs';
import {sectionChecksFor} from '../config/nmls/pe-course-checks.mjs';
import {createPeCourseHandler} from '../netlify/functions/_lib/nmls-pe-course-http.mjs';
const text='Synthetic learner analysis: separate the source evidence, missing decision and responsible next owner.';
const until=async(fn)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}assert.fail('DOM condition did not become true');};
test('25-unit workbench DOM→HTTP→SQL contribution, navigation and interrupted response',{skip:!process.env.PE_JSDOM_MODULE||(!process.env.PE_PGLITE_MODULE&&process.env.PE_COURSE_NATIVE_CI!=='1')},async t=>{
 if(!process.env.PE_JSDOM_MODULE)throw new Error('PE_JSDOM_MODULE required');
 const {JSDOM}=await import(pathToFileURL(process.env.PE_JSDOM_MODULE));
 const f=await peCourseFixture();t.after(()=>f.db.close());await f.enable();
 const html=await fs.readFile(new URL('../public/statecourse/student/pe-course/index.html',import.meta.url),'utf8');
 const code=(await Promise.all(['reading.mjs','pe-oil-controls.mjs','checks.mjs','video.mjs','course.mjs'].map(name=>fs.readFile(new URL('../public/statecourse/student/pe-course/'+name,import.meta.url),'utf8')))).map(s=>s.replace(/^import .*;\n/gm,'').replace(/^export /gm,'')).join('\n');
 const tabs=[];
 async function tab(actor,role='student'){
  const dom=new JSDOM(html,{url:`http://local/student/pe-course/?course=${ids.course}&role=${role}`,runScripts:'outside-only',pretendToBeVisual:true});tabs.push(dom);const w=dom.window;
  Object.defineProperty(w.crypto,'randomUUID',{value:randomUUID});w.setInterval=()=>1;w.document.hasFocus=()=>true;
  const handler=createPeCourseHandler(role,{enabled:()=>true,authenticate:async()=>({student:{id:actor}}),rpc:f.rpc,sameOrigin:()=>{}});
  let drop=false,hold=null;w.fetch=async(url,options)=>{const operation=JSON.parse(options.body).operation;const capture=operation==='snapshot'?hold:null;if(capture)hold=null;const response=await handler(new Request(new URL(url,w.location.href),options));if(capture){capture.started=true;await capture.wait;}if(drop&&operation==='submit'&&response.status===200){drop=false;throw new Error('Synthetic lost response after commit');}return response;};
  w.eval(code);await until(()=>!w.document.getElementById('activity').hidden);
  return {w,$:id=>w.document.getElementById(id),drop:()=>{drop=true;},holdSnapshot:()=>{let release;const control={started:false,wait:new Promise(r=>{release=r;}),release:()=>release()};hold=control;return control;}};
 }
 t.after(()=>tabs.forEach(d=>d.window.close()));
 const a=await tab(ids.a),b=await tab(ids.b),staff=await tab(ids.instructor,'instructor');
 await t.test('all25 units and readable preserved lesson are available; final locked',()=>{assert.equal(a.$('unit').options.length,25);assert.ok(a.$('lesson').textContent.length>20&&a.$('lesson').textContent.length<=4200);assert.ok(a.$('readingOutline').children.length>1);assert.match(a.$('finalGate').textContent,/never grants exam access/);assert.equal(staff.$('study').hidden,true);});
 const submit=async(tab,expected)=>{tab.$('response').value=text;tab.$('contribution').dispatchEvent(new tab.w.Event('submit',{bubbles:true,cancelable:true}));await until(expected);};
 const open=async(tab,unitId)=>{tab.$('unit').value=unitId;tab.$('unit').dispatchEvent(new tab.w.Event('change'));await until(()=>tab.$('title').textContent.includes(unitId));await until(()=>!tab.$('unit').disabled);};
 const count=async(actor,kind)=>(await f.db.query('select count(*)::int n from pe_course_events where actor_id=$1 and kind=$2',[actor,kind])).rows[0].n;
 // Answers every section check of the open unit through the page: read on to each check,
 // try a wrong option first (feedback, no pass), then the right one.
 const answerChecks=async(tab,unitId)=>{
  for(const item of sectionChecksFor(unitId)){
   const box=()=>tab.w.document.querySelector(`[data-item="${item.id}"]`);
   await until(()=>box());
   for(let i=0;i<60&&!box().querySelector('input');i++){tab.$('readingContinue').click();await new Promise(r=>setTimeout(r,5));}
   const wrong=['A','B','C','D'].find(c=>c!==item.correctChoice);
   const pick=async letter=>{const radio=box().querySelector(`input[value="${letter}"]`);radio.checked=true;radio.dispatchEvent(new tab.w.Event('change'));await until(()=>!box().querySelector('[data-action=check]').disabled);box().querySelector('[data-action=check]').click();};
   await pick(wrong);await until(()=>box()?.querySelector('.check-feedback'));assert.equal(box().querySelector('.check-passed'),null,'a wrong answer does not pass');
   await pick(item.correctChoice);await until(()=>box()?.querySelector('.check-passed'));
  }
 };
 await t.test('a unit without an assignment asks for no writing and completes on study time',async()=>{
  const unit=PE_COURSE_UNITS.find(u=>u.unit==='1A');
  assert.equal(a.$('contribution').dataset.operation,'');assert.equal(a.$('send').hidden,true);assert.equal(a.$('response').hidden,true);assert.equal(a.$('target').hidden,true);
  await f.observeTo(ids.a,'1A',unit.plannedMs);a.$('refresh').click();await until(()=>a.$('progress').textContent.includes('ready-to-complete'));
  assert.equal(a.$('contribution').dataset.operation,'','time alone does not offer completion while section checks are open');assert.match(a.$('prompt').textContent,/section checks/);
  await answerChecks(a,'1A');await until(()=>a.$('contribution').dataset.operation==='complete');
  assert.equal(a.$('send').hidden,false);assert.equal(a.$('send').textContent,'Mark unit complete');assert.equal(a.$('response').hidden,true);
  await submit(a,()=>a.$('progress').textContent.includes('Stage: complete'));
  assert.equal((await f.state(ids.a,'1A')).stage,'complete');assert.equal(await count(ids.a,'complete'),1);assert.equal(await count(ids.a,'submit'),0);
  assert.match(a.$('overall').textContent,/^1 of 25 units complete/);assert.equal(a.$('send').hidden,true);
 });
 const unit=PE_COURSE_UNITS.find(u=>u.unit==='3A');
 await open(a,'3A');await open(b,'3A');await open(staff,'3A');
 await f.observeTo(ids.a,'3A',unit.initialMinimumMs);a.$('refresh').click();await until(()=>a.$('contribution').dataset.operation==='submit');
 await t.test('an interrupted assignment send recovers to exactly one record',async()=>{
  assert.equal(a.$('response').hidden,false);assert.equal(a.$('send').textContent,'Send written assignment');
  a.drop();await submit(a,()=>!a.$('retry').hidden&&!a.$('retry').disabled);assert.match(a.$('status').textContent,/interrupted/);
  assert.equal(await count(ids.a,'submit'),1);
  a.$('retry').click();await until(()=>a.$('retry').hidden&&a.$('progress').textContent.includes('awaiting-instructor'));
  assert.equal(await count(ids.a,'submit'),1);assert.equal(a.$('contribution').dataset.operation,'');assert.equal(a.$('send').hidden,true);
 });
 await t.test('the instructor reviews it; the other learner never sees it',async()=>{
  b.$('refresh').click();await new Promise(r=>setTimeout(r,60));assert.equal(b.$('evidence').children.length,0);assert.equal(b.$('target').hidden,true);
  staff.$('refresh').click();await until(()=>staff.$('target').options.length===1&&!staff.$('send').disabled);assert.equal(staff.$('send').textContent,'Send feedback');
  await submit(staff,()=>staff.$('target').options.length===0&&staff.$('send').disabled);
  b.$('refresh').click();await new Promise(r=>setTimeout(r,60));assert.equal(b.$('evidence').children.length,0,'feedback on another learner stays private');
  a.$('refresh').click();await until(()=>a.$('evidence').children.length===2);
  assert.deepEqual([...a.$('evidence').querySelectorAll('summary')].map(x=>x.textContent.split(' · ')[0]),['Your written assignment','Instructor feedback']);
 });
 await t.test('the assignment unit completes only after feedback and the full study time',async()=>{
  assert.equal(a.$('contribution').dataset.operation,'');
  await f.observeTo(ids.a,'3A',unit.plannedMs);a.$('refresh').click();await until(()=>a.$('progress').textContent.includes('ready-to-complete'));
  await answerChecks(a,'3A');await until(()=>a.$('contribution').dataset.operation==='complete'&&!a.$('send').disabled);
  await submit(a,()=>a.$('progress').textContent.includes('Stage: complete'));assert.equal((await f.state(ids.a,'3A')).stage,'complete');
  assert.equal(await count(ids.a,'complete'),2);
 });
 await t.test('drafts are unit scoped and Back restores the correct unit',async()=>{
  a.$('response').value='Draft for unit 3A only';a.$('response').dispatchEvent(new a.w.Event('input'));
  a.$('unit').value='4B';a.$('unit').dispatchEvent(new a.w.Event('change'));await until(()=>a.$('title').textContent.includes('4B'));await until(()=>!a.$('unit').disabled);
  assert.equal(a.$('response').value,'');assert.match(a.w.location.search,/unit=4B/);
  a.$('response').value='Draft for unit 4B only';a.$('response').dispatchEvent(new a.w.Event('input'));
  a.w.history.back();await until(()=>a.$('title').textContent.includes('3A'));await until(()=>!a.$('unit').disabled);assert.equal(a.$('response').value,'Draft for unit 3A only');
 });
 await t.test('delayed old-unit snapshot cannot overwrite newer navigation',async()=>{
  const held=a.holdSnapshot();const event=new a.w.Event('pageshow');Object.defineProperty(event,'persisted',{value:true});a.w.dispatchEvent(event);await until(()=>held.started);
  a.$('unit').value='4B';a.$('unit').dispatchEvent(new a.w.Event('change'));await until(()=>a.$('title').textContent.includes('4B'));await until(()=>!a.$('unit').disabled);
  held.release();await new Promise(r=>setTimeout(r,40));assert.match(a.$('title').textContent,/4B/);assert.equal(a.$('unit').value,'4B');assert.equal(a.$('response').value,'Draft for unit 4B only');
 });
});
