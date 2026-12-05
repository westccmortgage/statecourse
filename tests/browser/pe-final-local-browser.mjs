// Local native PostgreSQL + rendered browser; all identity/review releases below
// are synthetic fixture records, not human SME or regulatory approvals.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {peFinalFixture,ids} from '../helpers/pe-final-fixture.mjs';
import {launchPe03BrowserDriver} from '../helpers/pe03-browser-driver.mjs';
import {createPeFinalHandler} from '../../netlify/functions/_lib/nmls-pe-final-http.mjs';
import {createPeCourseHandler} from '../../netlify/functions/_lib/nmls-pe-course-http.mjs';
if(process.env.PE_COURSE_NATIVE_CI!=='1')throw new Error('Native isolated final acceptance required');
const out=path.resolve('artifacts/pe-final/browser');await fs.mkdir(out,{recursive:true});
// Learner A completes all 25 units and the five reviewed assignments and both final cases, but
// passes only seven of the eight module quizzes: the final stays locked until the eighth.
let f=await peFinalFixture();await f.prepareTeaching();await f.passQuizzes(['PE01','PE02','PE03','PE04','PE05','PE06','PE07']);await f.course.advance(12*60*60000+20000);await f.course.ensurePolicy(ids.a);await f.releaseSynthetic();const drivers=[];
const report={completed:false,fixture:f.metadata,checks:[],requests:[],errors:[],productionTouched:false,humanApprovalEstablished:false,regulatoryApprovalEstablished:false};
let origin,drop=null,delayEdgeCourseSnapshot=false;
const authenticate=async event=>{const actor=ids[event.headers.cookie?.match(/pe-fixture-actor=([a-z]+)/)?.[1]];if(!actor)throw new Error('student_auth_required');return {student:{id:actor}};};
const handlers={
 '/api/student/pe-final':createPeFinalHandler('student',{enabled:()=>true,authenticate,rpc:(...args)=>f.rpc(...args),bank:f.bank}),
 '/api/admin/pe-final':createPeFinalHandler('instructor',{enabled:()=>true,authenticate,rpc:(...args)=>f.rpc(...args),bank:f.bank}),
 '/api/student/pe-course':createPeCourseHandler('student',{enabled:()=>true,authenticate,rpc:(...args)=>f.course.rpc(...args),video:{lookup:async()=>null}}),
 '/api/admin/pe-course':createPeCourseHandler('instructor',{enabled:()=>true,authenticate,rpc:(...args)=>f.course.rpc(...args)}),
};
const files={'/student/pe-course/pe-oil-controls.mjs':'student/pe-course/pe-oil-controls.mjs','/student/pe-final/':'student/pe-final/index.html','/student/pe-final/pe-final.mjs':'student/pe-final/pe-final.mjs','/student/pe-course/course.css':'student/pe-course/course.css','/staff/action-proof.js':'staff/action-proof.js','/staff/security.css':'staff/security.css'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,origin);
 if(handlers[url.pathname]){const chunks=[];for await(const chunk of req)chunks.push(chunk);const raw=Buffer.concat(chunks),input=JSON.parse(raw);if(delayEdgeCourseSnapshot&&url.pathname==='/api/student/pe-course'&&input.operation==='course-snapshot'){delayEdgeCourseSnapshot=false;await new Promise(resolve=>setTimeout(resolve,500));}const response=await handlers[url.pathname](new Request(url,{method:req.method,headers:req.headers,body:raw,duplex:'half'}));const projection=await response.clone().json();const delivery=projection.delivery||projection.units?.[0]?.delivery||(projection.policyId?projection:null);if(report.expiryIsolation&&url.pathname==='/api/student/pe-course'&&input.operation==='course-snapshot')report.expiryCourseGrant={serverAt:delivery.serverAt,deliveryUntil:delivery.deliveryUntil};report.requests.push({path:url.pathname,operation:input.operation,requestId:input.requestId||null,status:response.status,actorId:projection.actorId||projection.units?.[0]?.actorId||null,deliveryCode:delivery?.code||null,deliveryAllowed:delivery?.allowed??null});if(drop===input.operation){assert.equal(response.status,200,'Only drop committed successful responses');res.destroy();return;}res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;}
 if(url.pathname==='/away'){res.end('<!doctype html><title>Away</title><p>Local history fixture</p>');return;}
 const file=files[url.pathname];if(!file){res.writeHead(404).end();return;}res.setHeader('content-type',/\.m?js$/.test(file)?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(new URL('../../public/statecourse/'+file,import.meta.url)));
 }catch(e){report.errors.push(e.message);res.writeHead(500).end('Local fixture failure');}});
try{
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;process.env.STATECOURSE_BASE_URL=origin;
 const focusPage=async entry=>{await entry.driver.focus(entry.page);if(await entry.page.locator('#policyResume').isVisible())await entry.page.locator('#policyResume').click();await entry.page.locator('#workspace').waitFor({state:'visible'});};
 const actorPage=async(actor,{resume=true}={})=>{const driver=await launchPe03BrowserDriver({origin,viewport:{width:1100,height:900},artifactDir:out});drivers.push(driver);await driver.context.addCookies([{name:'pe-fixture-actor',value:actor,url:origin}]);const page=await driver.newPage();if(!resume)await driver.focus(page);const courseResponse=!resume?page.waitForResponse(response=>response.url()===origin+'/api/student/pe-course'&&response.request().postDataJSON()?.operation==='course-snapshot'&&response.status()===200):null;page.on('pageerror',e=>report.errors.push(e.message));await page.goto(`${origin}/student/pe-final/?course=${ids.course}${actor==='instructor'?'&role=instructor':''}`);await driver.focus(page);if(resume){await page.waitForFunction(()=>!document.getElementById('workspace').hidden||document.getElementById('policyResume')&&!document.getElementById('policyResume').disabled);await focusPage({driver,page});}else{await(await courseResponse).finished();await page.waitForFunction(()=>!document.getElementById('workspace').hidden&&document.querySelectorAll('#questions fieldset').length===25);await page.locator('#examForm').waitFor({state:'visible'});}return {driver,page,context:driver.context};};
 const idle=page=>page.waitForFunction(()=>!document.getElementById('refresh').disabled);
 const a=await actorPage('a');assert.equal(await a.page.locator('#begin').isEnabled(),false);assert.match(await a.page.locator('#holds').innerText(),/module quizzes required/);
 assert.match(await a.page.locator('[data-requirement=moduleQuizzesPassed]').innerText(),/Not yet: 7 of 8/);assert.match(await a.page.locator('[data-requirement=assignmentsReviewed]').innerText(),/Done: 5 of 5/);
 await a.page.screenshot({path:path.join(out,'01-eligibility-hold.png')});
 const staff=await actorPage('instructor');assert.equal(await staff.page.locator('#begin').isVisible(),false);assert.equal(await staff.page.locator('#checkResponse').count(),0,'no instructor learning-check form');
 await f.course.passQuiz(ids.a,'PE08');
 await focusPage(a);await a.page.locator('#refresh').click();await idle(a.page);assert.equal(await a.page.locator('#begin').isEnabled(),true);report.checks.push('Eligibility list counts units, reviewed assignments, module quizzes and final cases; the eighth quiz unlocks only the synthetic released fixture');
 drop='begin';await a.page.locator('#begin').click();await a.page.waitForFunction(()=>document.getElementById('status').textContent.includes('interrupted'));drop=null;await a.page.reload();await a.page.locator('#examForm').waitFor({state:'visible'});await idle(a.page);assert.equal(await a.page.locator('#questions fieldset').count(),25);assert.equal((await f.db.query('select count(*)::int n from pe_final_attempts')).rows[0].n,1);
 await a.page.locator('#submitExam').click();assert.match(await a.page.locator('#status').innerText(),/Answer every question/);
 let current=await f.state(ids.a);const firstId=current.attempt.attemptId,firstForm=(await f.db.query('select form from pe_final_attempts where id=$1',[firstId])).rows[0].form;
 const fillAnswers=async(page,form,count)=>{for(const [id,choice] of Object.entries(f.answers(form,count)))await page.locator(`input[name="${id}"][value="${choice}"]`).check();};
 await fillAnswers(a.page,firstForm,17);await a.page.reload();await a.page.locator('#examForm').waitFor({state:'visible'});assert.equal(await a.page.locator('#questions input:checked').count(),25);await a.page.screenshot({path:path.join(out,'02-protected-form-desktop.png')});
 await a.page.goto(`${origin}/away`);assert.equal(await a.page.title(),'Away');
 await a.page.goBack();await focusPage(a);await a.page.locator('#examForm').waitFor({state:'visible'});await idle(a.page);assert.equal(await a.page.locator('#questions input:checked').count(),25);
 await a.page.goForward();assert.equal(await a.page.title(),'Away');await a.page.goBack();await focusPage(a);await a.page.locator('#examForm').waitFor({state:'visible'});await idle(a.page);
 assert.equal(await a.page.locator('#questions input:checked').count(),25);assert.equal((await f.state(ids.a)).attempt.attemptId,firstId);assert.equal((await f.db.query('select count(*)::int n from pe_final_attempts')).rows[0].n,1);
 assert.equal(await a.page.locator('#grade').innerText(),'');
 report.checks.push('Back/Forward navigation restores the same active attempt and all answer drafts without a new form or instructor controls');
 const response=await a.page.evaluate(async()=>{const r=await fetch('/config/nmls/pe-final/bank-candidate.json');return r.status;});assert.equal(response,404);
 drop='submit';await a.page.locator('#submitExam').click();await a.page.waitForFunction(()=>document.getElementById('status').textContent.includes('interrupted'));drop=null;await a.page.reload();await a.page.waitForFunction(()=>document.getElementById('grade').textContent.includes('17/25'));await idle(a.page);assert.equal(await a.page.locator('#questions fieldset').count(),0);
 assert.equal((await f.db.query("select count(*)::int n from pe_final_receipts where actor_id=$1 and request->>'operation'='submit'",[ids.a])).rows[0].n,1);assert.equal(await a.page.locator('#begin').isEnabled(),false);
 report.checks.push('25-question protected form, required answers, answer-draft reload and original-ID begin/submit recovery; no static bank URL');
 current=await f.state(ids.a);await a.page.locator('#refresh').click();await idle(a.page);assert.equal(await a.page.locator('#begin').isEnabled(),false);assert.match(await a.page.locator('#remediation').innerText(),/pass the module quiz again/);await f.passQuizzes(current.grade.remediationModules);await a.page.locator('#refresh').click();await idle(a.page);assert.equal(await a.page.locator('#begin').isEnabled(),true);await a.page.locator('#begin').click();await a.page.locator('#examForm').waitFor({state:'visible'});await idle(a.page);
 current=await f.state(ids.a);const secondForm=(await f.db.query('select form from pe_final_attempts where id=$1',[current.attempt.attemptId])).rows[0].form;assert.equal(secondForm.questionIds.filter(id=>firstForm.questionIds.includes(id)).length,0);
 await fillAnswers(a.page,secondForm,18);await a.page.locator('#submitExam').click();await a.page.waitForFunction(()=>document.getElementById('grade').textContent.includes('18/25'));await idle(a.page);assert.equal(await a.page.locator('#questions fieldset').count(),0);assert.equal(await a.page.locator('#begin').isVisible(),false);
 current=await f.state(ids.a);assert.equal(current.grade.passed,true);assert.equal(current.grade.attemptNumber,2);for(const flag of ['creditEligible','certificateEligible','bankingEligible'])assert.equal(current[flag],false);
 await a.page.setViewportSize({width:390,height:844});await a.page.locator('#grade').scrollIntoViewIfNeeded();await a.page.screenshot({path:path.join(out,'03-private-result-mobile.png')});assert.equal(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 report.checks.push('Remediation by passing each missed module quiz again after the result, complementary retake, 18/25 boundary and no third attempt/credit issuance');report.result=current.grade;
 const b=await actorPage('b');assert.equal(await b.page.locator('#questions fieldset').count(),0);assert.equal(await b.page.locator('#begin').isEnabled(),false);assert.equal((await f.state(ids.b)).grade,null);report.checks.push('Other enrolled learner receives neither protected form nor another learner grade');
 // Separate fresh synthetic course, not a reset of either accepted attempt.
 for(const driver of drivers)await driver.close();drivers.length=0;await f.db.close();f=await peFinalFixture();await f.qualify();
 const expiring=await f.write(ids.a,'begin');await f.db.query("update pe_course_test_clock set now_at=to_timestamp($1::bigint/1000.0)-interval '10 seconds'",[expiring.attempt.expiresAt]);
 await f.db.exec("create table pe_final_test_wall_clock(started_at timestamptz not null);insert into pe_final_test_wall_clock values(clock_timestamp());grant select on pe_final_test_wall_clock to service_role;create or replace function pe_course_now() returns timestamptz language sql volatile set search_path=public,pg_temp as $$select t.now_at+(clock_timestamp()-a.started_at) from pe_course_test_clock t cross join pe_final_test_wall_clock a$$;");
 report.expiryIsolation=true;
 delayEdgeCourseSnapshot=true;const edgeRequestStart=report.requests.length;const edge=await actorPage('a',{resume:false});assert.equal(await edge.page.locator('#questions fieldset').count(),25);
 assert.ok(report.expiryCourseGrant,'Delayed course response metadata must be recorded before deadline assertions');assert.ok(Date.parse(report.expiryCourseGrant.serverAt)<expiring.attempt.expiresAt);assert.ok(Date.parse(report.expiryCourseGrant.deliveryUntil)>expiring.attempt.expiresAt,'Course policy grant must extend beyond the separately pinned form deadline');
 await edge.page.waitForTimeout(11000);assert.equal(await edge.page.locator('#questions fieldset').count(),0);assert.equal(await edge.page.locator('#workspace').isVisible(),false);
 const edgeRequests=report.requests.slice(edgeRequestStart);assert.equal(edgeRequests.filter(r=>r.path==='/api/student/pe-final'&&r.operation==='snapshot').length,1,'Expiry isolation must not refresh away the active-form snapshot');assert.equal(edgeRequests.some(r=>r.operation==='policy-resume'),false,'Expiry isolation must not invoke the ordinary auto-resume test helper');
 const expired=await f.state(ids.a);assert.equal(expired.attemptState,'expired');assert.equal(expired.attempt,null);assert.equal(expired.grade,null);
 report.checks.push('Actual final snapshot followed by a newer course response across form expiry cannot extend its independent monotonic display deadline');
 report.completed=true;
}finally{await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));for(const driver of drivers)await driver.close();await new Promise(resolve=>server.close(resolve));await f.db.close();}
assert.equal(report.completed,true);assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
