import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {mountIntake} from '../public/statecourse/student/nmls-instructions/intake.mjs';
import {intakePath, nmlsContext} from '../public/statecourse/student/nmls-instructions/paths.mjs';
import {GUIDE_VERSION, GUIDE_SOURCE, ROCS_DIGEST, recordIntake, hasPending, claimIntake, reserveRegistration} from '../netlify/functions/_lib/nmls-intake.mjs';
import edge from '../netlify/edge-functions/nmls-entry.js';
import retired from '../netlify/functions/student-nmls-demo.mts';

import { mortgageCourseDestination } from '../netlify/functions/_lib/nmls-course-entry.mjs';
import { NMLS_TRAINING_COURSE as course } from '../config/nmls-course-identity.mjs';

const html = readFileSync('public/statecourse/student/nmls-instructions/index.html','utf8');
const next = '/student/register/?return_to=' + encodeURIComponent('/student/start/?vertical=mortgage&goal=renew&state=CA');
const input = {next, rules:true, guide:true, rocsVersion:'4', guideVersion:GUIDE_VERSION};
test('the anonymous document screen contains the four official pages, the complete guide, and no credential fields', () => {
  const {document} = parseHTML(html);
  const pages = [...document.querySelectorAll('#rocsDocument .rocs-page')];
  // Normalized page text from the official PDF (SHA-256 571f651c690988c9b5e0c7c5c698a708604a66b43a500a7e9217d33214d3fc55).
  // HTML list markers take the place of the printed bullet and number glyphs.
  const expected = [
    '26dc62ad78a505771d5c0b919dd3533c67a1ba408f33993ec9a9575d208e720f',
    '9662a615eede979c65c0e3d2c8a5a8a63dddb1f48133f3bc0dbd0c2aabcebf82',
    'afbdbfcc30a4ca155ebcbcb0530681ec2063d92c9e144025ea314c1ac80efff0',
    '3378702e7ca72e06f8856c73d43927dec317173af31584dfcb785b0c205657ac',
  ];
  assert.deepEqual(pages.map(p => createHash('sha256').update(p.textContent.trim().replace(/\s+/g, ' ')).digest('hex')), expected);
  assert.equal(document.querySelector('input[type=email],input[type=password],iframe,object'),null);
  assert.equal(document.querySelectorAll('input[type=checkbox][required]').length,2);
  assert.equal(document.querySelectorAll('input[checked]').length,0);
  assert.deepEqual([...document.querySelectorAll('#biosigGuide a')].map(a=>new URL(a.href).host),['nmlsportal.csbs.org','player.vimeo.com','mortgage.nationwidelicensingsystem.org']);
  const originalGuide = document.querySelector('#biosigGuide .biosig-source').textContent.normalize('NFC').replace(/\s/gu, '');
  // Published BioSig-ID provider article, excluding its decorative logo and layout whitespace.
  assert.equal(createHash('sha256').update(originalGuide).digest('hex'), 'e31b1214235f137b16ff9d3663ecdcebeaf486457a0b5084cc5d62c5167c709d');
  assert.equal(document.querySelectorAll('#biosigGuide ol ol li').length, 3);
  assert.equal(html.includes(GUIDE_SOURCE),false);
});

test('an anonymous learner must acknowledge each document, remains on site, and can retry a failed save',async () => {
  const {document,window}=parseHTML(html);
  const calls=[], redirects=[];
  let fail = true;
  mountIntake(document,{search:'?next='+encodeURIComponent(next), replace:path=>redirects.push(path)},async (_url, options)=>{
    calls.push(JSON.parse(options.body));
    return Response.json(fail?{}:{acknowledged:true},{status:fail?503:201});
  });
  const rules=document.getElementById('agree'), guide=document.getElementById('guideAgree'), button=document.getElementById('continue');
  const submit=async()=>{document.getElementById('consent').dispatchEvent(new window.Event('submit',{cancelable:true}));await new Promise(resolve=>setImmediate(resolve));};
  for(const [a,b] of [[false,false],[true,false],[false,true]]){rules.checked=a;guide.checked=b;guide.dispatchEvent(new window.Event('change'));assert.equal(button.disabled,true);await submit();}
  assert.equal(calls.length,0);
  rules.checked=guide.checked=true;guide.dispatchEvent(new window.Event('change'));await submit();
  assert.equal(button.disabled,false);assert.equal(redirects.length,0);fail=false;await submit();
  assert.deepEqual(redirects,[next]);assert.deepEqual(calls.at(-1),input);
});

test('NMLS account, course, PE, CE and bookmarks are routed before HTML; Real Estate is independent', async()=>{
  const real='/student/register/?return_to='+encodeURIComponent('/student/start/?vertical=real-estate&goal=licensed&state=CA');
  for(const path of [real, '/student/register/','//elsewhere.test/student/nmls-course/','/student/nmls-training/nmls-training.mjs']){
    assert.equal(nmlsContext(path),null);
  }
  const directPE = nmlsContext('/student/register/?vertical=mortgage&goal=licensed&state=FL');
  assert.equal(directPE.target,'/student/start/?vertical=mortgage&goal=licensed&state=FL');
  assert.equal(directPE.national,false);
  const request=path=>new Request(new URL(path,'https://statecourse.test'));
  for (const path of [next,'/student/sign-in/?return_to=%2Fstudent%2Fnmls-course%2F','/student/start/?vertical=mortgage&goal=licensed&state=TX',
    '/student/nmls-course/?enrollment_id='+randomUUID(),'/student/nmls-training/index.html','/enroll/?course=nmls-ce-2026-comprehensive-8']){
    const result=await edge(request(path),{next:()=>assert.fail('protected HTML sent before consent')});
    assert.equal(result.status,303);assert.equal(new URL(result.headers.get('location')).pathname,'/student/nmls-instructions/');
    assert.equal(new URL(result.headers.get('location')).searchParams.get('next'),path);
  }
  assert.equal(await edge(request(real),{}),undefined);
  assert.equal((await retired()).status,410);
  assert.equal(intakePath('//foreign.test'),'/student/nmls-instructions/?next=%2Fstudent%2Fnmls-course%2F');
});

test('anonymous receipt is versioned, unguessable and independent of an account', async()=>{
  let row; const write=async(path,{body})=>{assert.equal(path,'nmls_entry_receipts');row=body;};
  for(const invalid of [{rules:false},{guide:false},{rocsVersion:'3'},{guideVersion:'old'}])
    await assert.rejects(()=>recordIntake({...input,...invalid},null,()=>assert.fail()),/both_acknowledgments_required/);
  const token=await recordIntake(input,null,write);
  assert.equal(token.length,43);assert.equal(row.student_id,null);assert.equal(row.scope_version,'2026.3');
  assert.equal(row.token_digest,createHash('sha256').update(token).digest('hex'));
  assert.equal(await hasPending({headers:{}},()=>assert.fail()),false);
  const event={headers:{cookie:'__Host-sc_nmls_read='+token}};
  const student=randomUUID();let owner=null;
  const update=async(path,options)=>{
    assert.ok(path.includes(row.token_digest) && path.includes('student_id=is.null') && path.includes('acknowledged_at=gte.'));
    if(owner) return [];if(options) owner=options.body.student_id;return [{acknowledged_at:'test'}];
  };
  let reserved = null;
  const reserve = async (filter,{body}) => {
    assert.ok(filter.includes('registration_digest.is.null') && filter.includes(body.registration_digest));
    assert.ok(!filter.includes('@'));
    if (reserved && reserved !== body.registration_digest) return [];
    reserved = body.registration_digest;
    return [{acknowledged_at:'test'}];
  };
  await reserveRegistration(event,{returnTo:nmlsContext(next).target,email:'First@example.test'},reserve);
  await reserveRegistration(event,{returnTo:nmlsContext(next).target,email:'first@EXAMPLE.test'},reserve);
  await assert.rejects(reserveRegistration(event,{returnTo:nmlsContext(next).target,email:'second@example.test'},reserve),/nmls_instructions_required/);
  assert.equal(await hasPending(event,update),true);
  assert.equal(await claimIntake(event,student,"first@example.test",update),true);
  assert.equal(await claimIntake(event,randomUUID(),"second@example.test",update),false);
  assert.equal(await hasPending(event,update),false);
});

test('course application is transactional, owned, versioned, once per enrollment and preserves initial timestamps', {skip:!process.env.NMLS_TEST_PGLITE_MODULE}, async()=>{
  const {PGlite}=await import(process.env.NMLS_TEST_PGLITE_MODULE);
  const db=new PGlite();
  try{
    await db.exec(`create role service_role bypassrls; create role anon; create role authenticated;
      create table public.students(id uuid primary key);
      create table public.courses(id text primary key, product_type text);
      create table public.enrollments(id uuid primary key,student_id uuid,course_id text references public.courses(id),course_version text);
      grant select on public.enrollments,public.courses to service_role;`);
    for(const name of ['036_nmls_course_rocs_receipts','037_nmls_biosig_instruction_receipts','038_nmls_entry_receipts','039_nmls_registration_receipt'])
      await db.exec(readFileSync('database/'+name+'.sql','utf8'));
    const id=randomUUID(), other=randomUUID(), first=randomUUID(), second=randomUUID(), real=randomUUID(), old=randomUUID();
    await db.query('insert into public.students values ($1),($2)',[id,other]);
    await db.exec("insert into public.courses values ('ce','mortgage_continuing_education'),('real','real_estate_prelicense')");
    await db.query("insert into public.enrollments values($1,$4,'ce','2'),($2,$4,'ce','2'),($3,$4,'real','2'),($5,$4,'ce','1')",[first,second,real,id,old]);
    await db.query("insert into public.nmls_entry_receipts(token_digest,rocs_version,document_sha256,guide_version,student_id,scope_course,scope_version,acknowledged_at) values($1,'4',$2,$3,$4,'ce','2','2026-11-30T09:02:00Z')",['a'.repeat(64),ROCS_DIGEST,GUIDE_VERSION,id]);
    await db.exec('set role anon');await assert.rejects(db.query('select * from public.nmls_entry_receipts'),/permission denied/);
    await db.exec('set role service_role');
    const apply=async(actor,enrollment)=>(await db.query('select public.nmls_apply_entry_receipt($1,$2,$3,$4,$5,$6) as ok',[actor,enrollment,'4',ROCS_DIGEST,GUIDE_VERSION,GUIDE_SOURCE])).rows[0].ok;
    assert.equal(await apply(other,first),false);assert.equal(await apply(id,real),false);assert.equal(await apply(id,old),false);
    assert.equal(await apply(id,first),true);assert.equal(await apply(id,first),true);assert.equal(await apply(id,second),false);
    const [{accepted_at,acknowledged_at}]=(await db.query('select a.accepted_at,b.acknowledged_at from public.nmls_course_rocs_receipts a join public.nmls_biosig_instruction_receipts b using(enrollment_id)')).rows;
    assert.equal(accepted_at.toISOString(),'2026-11-30T09:02:00.000Z');assert.equal(+acknowledged_at,+accepted_at);
  }finally{await db.close();}
});

test('mortgage entry uses the verified account and an assigned reviewer enrollment before practice', async () => {
  const cannotCall = () => assert.fail('unexpected database operation');
  const user = email => ({ id: 'owner', email, email_confirmed_at: '2026-11-30' });
  for (const email of ['jesquina@csbs.org', 'mgallagher@csbs.org', 'nmls-open-review@statecourse.com']) {
    const href = await mortgageCourseDestination(user(email), { enroll: cannotCall, request: async path => {
      assert.ok(path.includes('student_id=eq.owner') && path.includes('review_role=in.(student_reviewer,regulator_reviewer)'));
      return [{ id: 'assigned', status: 'active' }];
    } });
    assert.equal(href, '/student/nmls-course/?enrollment_id=assigned');
  }
  assert.equal(await mortgageCourseDestination(user('expired@example.test'), { enroll: cannotCall,
    request: async () => [{ id: 'old', status: 'withdrawn' }] }), '/student/');
  const enrollment = {id:'enrollment-1',student_id:'owner',course_id:course.id,course_version:course.version,
    enrollment_origin:'training',compliance_credit_eligible:false,status:'active'};
  // A student's own enrollment opens the course itself: the same route the student
  // reviewers use, with the Rules of Conduct, BioSig-ID checks and timed lessons.
  const kept = process.env.NMLS_COURSE_STUDENT_ACCESS; delete process.env.NMLS_COURSE_STUDENT_ACCESS;
  try {
    for (const email of ['eight_test_1@statecourse.com','eight_test_2@statecourse.com','regular@example.test']) {
      for (const row of [enrollment, { ...enrollment, review_role: null }]) {
        assert.equal(await mortgageCourseDestination(user(email),{request:async()=>[],enroll:async()=>({enrollment:row})}),
          '/student/nmls-course/?enrollment_id=enrollment-1');
      }
    }
    // Switched off, the same enrollment opens free practice, as before.
    process.env.NMLS_COURSE_STUDENT_ACCESS = 'off';
    assert.equal(await mortgageCourseDestination({ ...user('regular@example.test'), id: enrollment.student_id }, {
      request: async () => [], enroll: async () => ({ enrollment }) }), '/student/nmls-training/?enrollment_id=enrollment-1');
  } finally { if (kept === undefined) delete process.env.NMLS_COURSE_STUDENT_ACCESS; else process.env.NMLS_COURSE_STUDENT_ACCESS = kept; }
});

test('scoped password signup, login and Google authorization reject a missing receipt before contacting Auth', async t => {
  const {legacyHandler: register} = await import('../netlify/functions/student-register.mjs');
  const {legacyHandler: login} = await import('../netlify/functions/student-session.mjs');
  const {default: oauth} = await import('../netlify/functions/student-account.mjs');
  const original = globalThis.fetch, old = process.env.STATECOURSE_BASE_URL, oldNetlify = globalThis.Netlify;
  const origin = 'https://school.test';
  process.env.STATECOURSE_BASE_URL = origin;
  globalThis.Netlify = {env:{get:name => ({STATECOURSE_BASE_URL:origin, SUPABASE_URL:'https://db.test', SUPABASE_ANON_KEY:'test'})[name]}};
  globalThis.fetch = () => assert.fail('Auth must not be contacted');
  t.after(()=>{globalThis.fetch=original;globalThis.Netlify=oldNetlify;if(old===undefined)delete process.env.STATECOURSE_BASE_URL;else process.env.STATECOURSE_BASE_URL=old;});
  const body={firstName:'Test',lastName:'Student',email:'example@example.test',password:'Synthetic test password',returnTo:nmlsContext(next).target};
  const event={httpMethod:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)};
  for (const handler of [register,login]) {
    const result=await handler(event);
    assert.equal(result.statusCode,428);assert.equal(JSON.parse(result.body).error,'nmls_instructions_required');
  }
  const result=await oauth(new Request(origin+'/api/student/account',{method:'POST',headers:event.headers,
    body:JSON.stringify({action:'google_start',returnTo:body.returnTo})}));
  assert.equal(result.status,428);
});
