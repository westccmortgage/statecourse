import { PE_DELIVERY_RULES } from '../../../config/nmls/pe-delivery-model.mjs';
import {validatePeOilDelivery,validatePeOilEvidence} from '../../../lib/nmls-pe-oil-policy.mjs';
import { PE_COURSE_DEFINITION, PE_COURSE_UNITS } from '../../../config/nmls/pe-course-definition.mjs';
import lessons from '../../../config/nmls/pe-course/lessons.json' with {type:'json'};
import {peUnitVideo} from './nmls-pe-video.mjs';
import {PE_COURSE_CHECK_ITEMS,PE_COURSE_CHECKS_DIGEST,PE_CHECK_RULES,projectCheckItem,sectionCheckFeedback,quizRequiredCorrect} from '../../../config/nmls/pe-course-checks.mjs';
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const invalid = () => { throw new Error('pe_course_invalid_request'); };
export function validatePeCourseRequest(input, role) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || !['student','instructor'].includes(role)) invalid();
  const readiness=['readiness-snapshot','present-rocs','accept-rocs','decline-rocs','save-self-reported-id','start-track'];
  const checks=['checks-snapshot','check-answer','quiz-submit'];
  const reads=['snapshot','export','course-snapshot','course-export','policy-snapshot','readiness-snapshot','checks-snapshot','unit-video'];
  const operations=role==='instructor'?[...reads.filter(x=>x!=='readiness-snapshot'),'feedback']:[...reads,'observe','submit','complete','policy-break','policy-resume','check-answer','quiz-submit',...readiness.slice(1)];
  if(!operations.includes(input.operation))invalid();
  const keys=['operation','courseId'];
  const unitScoped=!input.operation.startsWith('course-')&&!input.operation.startsWith('policy-')&&!readiness.includes(input.operation)&&!checks.includes(input.operation)&&input.operation!=='unit-video';
  if(unitScoped||['check-answer','unit-video'].includes(input.operation))keys.push('unitId');
  if(!reads.includes(input.operation))keys.push('actorId','requestId',...(unitScoped?['expectedRevision']:[]));
  if(input.operation==='check-answer')keys.push('itemId','choice');
  if(input.operation==='quiz-submit')keys.push('moduleId','answers');
  if(input.operation==='observe')keys.push('tabId','mode');
  if(['submit','feedback'].includes(input.operation))keys.push('text');
  if(input.operation==='feedback')keys.push('targetId');
  if(['accept-rocs','decline-rocs'].includes(input.operation))keys.push('presentationId');
  if(input.operation==='save-self-reported-id')keys.push('nmlsId');
  if(Reflect.ownKeys(input).length!==keys.length||keys.some(k=>!Object.hasOwn(input,k))||!uuid(input.courseId))invalid();
  if(keys.includes('unitId')&&!PE_COURSE_UNITS.some(u=>u.unit===input.unitId))invalid();
  if(!reads.includes(input.operation)&&(!uuid(input.actorId)||!uuid(input.requestId)||(unitScoped&&(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>2147483647))))invalid();
  if(input.operation==='check-answer'&&(!PE_COURSE_CHECK_ITEMS.some(i=>i.id===input.itemId&&i.unit===input.unitId&&i.kind==='section')||!PE_CHECK_RULES.choices.includes(input.choice)))invalid();
  if(input.operation==='quiz-submit'){
   const quiz=PE_COURSE_CHECK_ITEMS.filter(i=>i.module===input.moduleId&&i.kind==='quiz');
   if(!quiz.length||!input.answers||Object.getPrototypeOf(input.answers)!==Object.prototype||Object.keys(input.answers).length!==quiz.length||quiz.some(i=>!PE_CHECK_RULES.choices.includes(input.answers[i.id])))invalid();
  }
  if(keys.includes('targetId')&&!uuid(input.targetId))invalid();
  if(keys.includes('presentationId')&&!uuid(input.presentationId))invalid();
  if(keys.includes('nmlsId')&&(typeof input.nmlsId!=='string'||input.nmlsId.trim().length<1||input.nmlsId.length>64))invalid();
  if(input.operation==='observe'&&(!uuid(input.tabId)||!['active','paused'].includes(input.mode)))invalid();
  if(keys.includes('text')&&(typeof input.text!=='string'||input.text.trim().length<20||input.text.length>8000))invalid();
  return {...input,courseHash:PE_COURSE_DEFINITION.contentHash,...(checks.includes(input.operation)?{checksDigest:PE_COURSE_CHECKS_DIGEST}:{})};
}

export async function executePeCourse(input,actorId,role,{rpc,video={}}) {
  if(!uuid(actorId))throw new Error('pe_course_access_denied');
  const {actorId:expectedActor,...request}=validatePeCourseRequest(input,role);
  if(expectedActor&&expectedActor!==actorId)throw new Error('pe_course_access_denied');
  if(request.operation==='unit-video'){
   // The unit snapshot decides access (roster, prerequisites, track, delivery policy) first.
   const {courseHash,...rest}=request;
   const state=await executePeCourse({...rest,operation:'snapshot'},actorId,role,{rpc});
   if(role==='student'&&!state.delivery.allowed)throw new Error('pe_course_delivery_paused');
   return {...await peUnitVideo(request.unitId,video),actorId,courseId:request.courseId,delivery:state.delivery};
  }
  const result=await rpc('pe_course_dispatch',{p_actor_id:actorId,p_role:role,p_request:request});
  if(['readiness-snapshot','present-rocs','accept-rocs','decline-rocs','save-self-reported-id','start-track'].includes(request.operation))return validatePeReadinessState(result,actorId,request.courseId);
  if(['checks-snapshot','check-answer','quiz-submit'].includes(request.operation))return publicCheckState(validatePeCheckState(result,actorId,role,request),role);
  if(request.operation.startsWith('policy-')){validatePeOilDelivery(result,actorId,request.courseId,role);return result;}
  if(request.operation.startsWith('course-')) {
    if(!result||Object.keys(result).length!==(request.operation==='course-export'?7:6)||!Array.isArray(result.units)||result.units.length!==25||
      ['creditEligible','certificateEligible','bankingEligible','protectedFinalAvailable','durationValidated'].some(k=>result[k]!==false))throw new Error('pe_course_unavailable');
    if(request.operation==='course-export')validatePeOilEvidence(result.policyEvidence,actorId,request.courseId,role);
    const seen=new Set();
    for(const state of result.units){
      const unit=PE_COURSE_UNITS.find(u=>u.unit===state?.cohort?.unitId);
      if(!unit||seen.has(unit.unit))throw new Error('pe_course_unavailable');
      seen.add(unit.unit);validatePeCourseState(state,actorId,role,request.courseId,unit);
    }
    return {...result,definition:PE_COURSE_DEFINITION,progress:courseProgress(result.units,role),units:result.units.map(s=>publicUnitState(s,PE_COURSE_UNITS.find(u=>u.unit===s.cohort.unitId),role))};
  }
  const unit=PE_COURSE_UNITS.find(u=>u.unit===request.unitId);
  validatePeCourseState(result,actorId,role,request.courseId,unit);
  return {...publicUnitState(result,unit,role),definition:PE_COURSE_DEFINITION,lessonText:role==='instructor'||result.delivery.allowed?lessons[unit.module]:''};
}

export function validatePeReadinessState(state,actorId,courseId){
 const fail=()=>{throw new Error('pe_course_unavailable');};
 const exact=(value,keys)=>value&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
 const base=['schemaVersion','actorId','courseId','mode','ready','holds','track','creditEligible','certificateEligible','bankingEligible'];
 const track=validatePeTrack(state?.track,fail);
 if(!state||state.schemaVersion!==1||state.actorId!==actorId||state.courseId!==courseId||!['private_noncredit','prerequisite_bound'].includes(state.mode)||typeof state.ready!=='boolean'||!Array.isArray(state.holds)||new Set(state.holds).size!==state.holds.length||state.holds.some(x=>!['rocs_document_unavailable','identity_verification_required','rocs_acceptance_required'].includes(x))||state.creditEligible!==false||state.certificateEligible!==false||state.bankingEligible!==false)fail();
 if(state.mode==='private_noncredit'){if(!exact(state,base)||!state.ready||state.holds.length)fail();return {schemaVersion:1,actorId,courseId,mode:'private_noncredit',ready:true,holds:[],track,creditEligible:false,certificateEligible:false,bankingEligible:false};}
 const keys=[...base,'course','identity','rocs','serverAt',...(Object.hasOwn(state,'presentationId')?['presentationId']:[])];
 if(!exact(state,keys)||!exact(state.course,['title','opensAt','closesAt','assignedInstructorId'])||typeof state.course.title!=='string'||!uuid(state.course.assignedInstructorId)||!Number.isFinite(Date.parse(state.course.opensAt))||!Number.isFinite(Date.parse(state.course.closesAt))||Date.parse(state.course.closesAt)<=Date.parse(state.course.opensAt)||!exact(state.identity,['status','selfReportedNmlsId','verifiedAt'])||!['pending','verified','revoked'].includes(state.identity.status)||!(state.identity.selfReportedNmlsId===null||typeof state.identity.selfReportedNmlsId==='string')||!(state.identity.verifiedAt===null||Number.isFinite(Date.parse(state.identity.verifiedAt)))||!exact(state.rocs,['available','version','documentHash','renderedHash','acceptedAt','text'])||typeof state.rocs.available!=='boolean'||typeof state.rocs.version!=='string'||!(state.rocs.documentHash===null||/^[a-f0-9]{64}$/.test(state.rocs.documentHash))||!(state.rocs.renderedHash===null||/^[a-f0-9]{64}$/.test(state.rocs.renderedHash))||!(state.rocs.acceptedAt===null||Number.isFinite(Date.parse(state.rocs.acceptedAt)))||!(state.rocs.text===null||typeof state.rocs.text==='string')||!Number.isFinite(Date.parse(state.serverAt))||(Object.hasOwn(state,'presentationId')&&!uuid(state.presentationId)))fail();
 if(state.rocs.available&&(!state.rocs.documentHash||!state.rocs.renderedHash)||state.ready&&state.holds.length||(state.identity.verifiedAt&&Date.parse(state.identity.verifiedAt)>Date.parse(state.serverAt)&&!state.holds.includes('identity_verification_required'))||(state.rocs.acceptedAt&&Date.parse(state.rocs.acceptedAt)>Date.parse(state.serverAt)&&!state.holds.includes('rocs_acceptance_required')))fail();
 return {schemaVersion:1,actorId,courseId,mode:'prerequisite_bound',ready:state.ready,holds:[...state.holds],track,course:{...state.course},identity:{...state.identity},rocs:{...state.rocs},serverAt:state.serverAt,...(state.presentationId?{presentationId:state.presentationId}:{}),creditEligible:false,certificateEligible:false,bankingEligible:false};
}

// Per-learner track: 5, 10 or 14 calendar days, started within 30 days of purchase.
export function validatePeTrack(track,fail){
 if(track===null)return null;
 const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 const keys=['trackDays','purchasedAt','startBy','startedAt','endsAt'];
 if(!track||Object.getPrototypeOf(track)!==Object.prototype||Object.keys(track).length!==keys.length||keys.some(k=>!Object.hasOwn(track,k))||
  !PE_DELIVERY_RULES.trackDays.includes(track.trackDays)||!date(track.purchasedAt)||!date(track.startBy)||Date.parse(track.startBy)-Date.parse(track.purchasedAt)!==PE_DELIVERY_RULES.daysToStartAfterPurchase*86400000||
  (track.startedAt===null)!==(track.endsAt===null))fail();
 if(track.startedAt!==null){
  const start=Date.parse(track.startedAt),end=Date.parse(track.endsAt);
  // Inclusive local calendar dates: at most trackDays days, plus one hour of DST slack.
  if(!date(track.startedAt)||!date(track.endsAt)||start<Date.parse(track.purchasedAt)||start>=Date.parse(track.startBy)||end<=start||end-start>track.trackDays*86400000+3600000||track.trackDays>PE_DELIVERY_RULES.maxWindowDays)fail();
 }
 return {...track};
}

// The retired peer-and-revision design left prompt texts in units.json. They are kept there
// (the authored content hash covers them) but never sent to a browser.
const RETIRED_UNIT_FIELDS=['peer','revision','evidence'];
function publicUnit(unit){const out={...unit};for(const k of RETIRED_UNIT_FIELDS)delete out[k];return out;}
function publicUnitState(state,unit,role){const allowed=role==='instructor'||state.delivery.allowed;const shown=publicUnit(unit);return {...state,evidence:allowed?state.evidence:[],unit:allowed?shown:{...shown,task:'',probe:'',read:''}};}

// Checks readback is an authority boundary too: a learner may only receive their own answers
// and quiz attempts, and every result must agree with the reviewed keys.
export function validatePeCheckState(state,actorId,role,request){
 const fail=()=>{throw new Error('pe_course_unavailable');};
 const plainObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const exact=(x,keys)=>plainObj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 if(!exact(state,['schemaVersion','courseId','actorId','role','checksDigest','quizPassPercent','serverAt','delivery','receiptId','outcome','answers','quizzes','creditEligible','certificateEligible','bankingEligible'])||
  state.schemaVersion!==1||state.courseId!==request.courseId||state.actorId!==actorId||state.role!==role||state.checksDigest!==PE_COURSE_CHECKS_DIGEST||state.quizPassPercent!==PE_CHECK_RULES.quizPassPercent||
  !date(state.serverAt)||!Array.isArray(state.answers)||!Array.isArray(state.quizzes)||!(state.receiptId===null||uuid(state.receiptId))||['creditEligible','certificateEligible','bankingEligible'].some(k=>state[k]!==false))fail();
 if(role==='student')validatePeOilDelivery(state.delivery,actorId,request.courseId,role);else if(state.delivery!==null)fail();
 const ids=new Set();let sequence=0;const passedSections=new Set();
 for(const a of state.answers){
  const item=PE_COURSE_CHECK_ITEMS.find(i=>i.id===a?.itemId);
  if(!exact(a,['id','sequence','actorId','itemId','choice','correct','answeredAt'])||!uuid(a.id)||ids.has(a.id)||!Number.isSafeInteger(a.sequence)||a.sequence<=sequence||!uuid(a.actorId)||
   !item||item.kind!=='section'||!PE_CHECK_RULES.choices.includes(a.choice)||a.correct!==(a.choice===item.correctChoice)||!date(a.answeredAt)||Date.parse(a.answeredAt)>Date.parse(state.serverAt)||
   (role==='student'&&a.actorId!==actorId))fail();
  const key=a.actorId+':'+a.itemId;if(passedSections.has(key))fail();if(a.correct)passedSections.add(key);
  ids.add(a.id);sequence=a.sequence;
 }
 sequence=0;
 for(const q of state.quizzes){
  const total=PE_COURSE_CHECK_ITEMS.filter(i=>i.module===q?.moduleId&&i.kind==='quiz').length;
  if(!exact(q,['id','sequence','actorId','moduleId','correct','total','requiredCorrect','passed','submittedAt'])||!uuid(q.id)||ids.has(q.id)||!Number.isSafeInteger(q.sequence)||q.sequence<=sequence||!uuid(q.actorId)||
   !total||q.total!==total||q.requiredCorrect!==quizRequiredCorrect(total)||!Number.isSafeInteger(q.correct)||q.correct<0||q.correct>total||q.passed!==(q.correct>=q.requiredCorrect)||
   !date(q.submittedAt)||Date.parse(q.submittedAt)>Date.parse(state.serverAt)||(role==='student'&&q.actorId!==actorId))fail();
  ids.add(q.id);sequence=q.sequence;
 }
 const o=state.outcome;
 if(['checks-snapshot'].includes(request.operation)){if(o!==null||state.receiptId!==null)fail();}
 else if(request.operation==='check-answer'){
  const item=PE_COURSE_CHECK_ITEMS.find(i=>i.id===request.itemId);
  const answer=state.answers.find(a=>a.id===state.receiptId);
  if(!exact(o,['kind','itemId','choice','correct'])||o.kind!=='section'||o.itemId!==request.itemId||o.choice!==request.choice||o.correct!==(request.choice===item.correctChoice)||!answer||answer.itemId!==o.itemId||answer.correct!==o.correct)fail();
 }else{
  const quiz=PE_COURSE_CHECK_ITEMS.filter(i=>i.module===request.moduleId&&i.kind==='quiz');
  const correct=quiz.filter(i=>request.answers[i.id]===i.correctChoice).length,required=quizRequiredCorrect(quiz.length),passed=correct>=required;
  const attempt=state.quizzes.find(q=>q.id===state.receiptId);
  if(!exact(o,['kind','moduleId','correct','total','requiredCorrect','passed','results'])||o.kind!=='quiz'||o.moduleId!==request.moduleId||o.correct!==correct||o.total!==quiz.length||o.requiredCorrect!==required||o.passed!==passed||!attempt||attempt.correct!==correct)fail();
  if(passed?!exact(o.results,quiz.map(i=>i.id))||quiz.some(i=>o.results[i.id]!==(request.answers[i.id]===i.correctChoice)):o.results!==null)fail();
 }
 return state;
}

// What the page needs: the questions without keys, and feedback only where the rules allow it.
function publicCheckState(state,role){
 const own=state.answers.filter(a=>a.actorId===state.actorId);
 const passedItems=new Set(own.filter(a=>a.correct).map(a=>a.itemId));
 const o=state.outcome;
 let outcome=null;
 if(o?.kind==='section'){const item=PE_COURSE_CHECK_ITEMS.find(i=>i.id===o.itemId);outcome={kind:'section',itemId:o.itemId,choice:o.choice,...sectionCheckFeedback(item,o.choice,o.correct)};}
 else if(o?.kind==='quiz')outcome={...o,rationales:o.passed?Object.fromEntries(PE_COURSE_CHECK_ITEMS.filter(i=>i.module===o.moduleId&&i.kind==='quiz').map(i=>[i.id,i.rationale])):null};
 const sections=PE_COURSE_CHECK_ITEMS.filter(i=>i.kind==='section').map(i=>({...projectCheckItem(i),passed:passedItems.has(i.id),
  ...(passedItems.has(i.id)?{rationale:i.rationale,sources:i.sources}:{})}));
 const modules=[...new Set(PE_COURSE_CHECK_ITEMS.map(i=>i.module))].map(module=>{
  const items=PE_COURSE_CHECK_ITEMS.filter(i=>i.module===module&&i.kind==='quiz');
  const attempts=state.quizzes.filter(q=>q.actorId===state.actorId&&q.moduleId===module);
  return {module,total:items.length,requiredCorrect:quizRequiredCorrect(items.length),passed:attempts.some(q=>q.passed),attempts:attempts.length,
   questions:role==='student'?items.map(projectCheckItem):[]};
 });
 return {...state,outcome,sections,modules};
}

function courseProgress(states,role) {
  const categories=Object.fromEntries(['federal_law','ethics','nontraditional','elective'].map(k=>[k,{plannedMs:0,observedMs:0,completedUnits:0,unitCount:0}]));
  for(const state of states){const c=categories[state.cohort.category];c.plannedMs+=state.cohort.plannedMs;c.observedMs+=state.observedMs;c.unitCount++;if(state.stage==='complete')c.completedUnits++;}
  const completedUnits=states.filter(s=>s.stage==='complete').length;
  return {role,unitCount:25,completedUnits,allTeachingEvidenceRecorded:role==='student'&&completedUnits===25,
    observedMs:states.reduce((n,s)=>n+s.observedMs,0),plannedMs:60000000,categories,
    protectedFinal:{available:false,reasons:['protected_pe_final_not_installed','timing_study_unvalidated','human_teaching_review_pending','hosted_identity_and_rocs_acceptance_pending','regulatory_release_pending']}};
}

export function validatePeCourseState(state,actorId,role,courseId,unit) {
  const fail=()=>{throw new Error('pe_course_unavailable');};
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
  const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
  if(!exact(state,['schemaVersion','delivery','cohort','actorId','role','revision','stage','observedMs','serverAt','evidence','receiptId','creditEligible','certificateEligible','bankingEligible','durationValidated']))fail();
  validatePeOilDelivery(state.delivery,actorId,courseId,role);
  if(state.schemaVersion!==1||state.actorId!==actorId||state.role!==role||!integer(state.revision)||!integer(state.observedMs)||!date(state.serverAt)||!Array.isArray(state.evidence)||!(state.receiptId===null||uuid(state.receiptId))||state.creditEligible!==false||state.certificateEligible!==false||state.bankingEligible!==false||state.durationValidated!==false)fail();
  if(!exact(state.cohort,['id','title','definitionId','contentHash','timezone','opensAt','closesAt','assignedInstructorId','courseId','unitId','category','initialMinimumMs','plannedMs'])||!uuid(state.cohort.id)||state.cohort.courseId!==courseId||state.cohort.unitId!==unit.unit||state.cohort.category!==unit.category||state.cohort.initialMinimumMs!==unit.initialMinimumMs||state.cohort.plannedMs!==unit.plannedMs||state.cohort.definitionId!==PE_COURSE_DEFINITION.id||state.cohort.contentHash!==unit.contentHash||!uuid(state.cohort.assignedInstructorId)||typeof state.cohort.title!=='string'||typeof state.cohort.timezone!=='string'||!date(state.cohort.opensAt)||!date(state.cohort.closesAt)||Date.parse(state.cohort.closesAt)<=Date.parse(state.cohort.opensAt))fail();
  if(!(role==='instructor'?['instructor-review']:['observe','initial-submission','awaiting-instructor','ready-to-complete','complete']).includes(state.stage))fail();
  let sequence=0;
  for(const event of state.evidence){
    if(!exact(event,['id','sequence','actorId','kind','at','revision','targetId','body'])||!uuid(event.id)||!uuid(event.actorId)||!integer(event.sequence)||event.sequence<=sequence||!integer(event.revision)||event.revision<1||!date(event.at)||!record(event.body)||!['observe','submit','feedback','complete'].includes(event.kind))fail();
    sequence=event.sequence;
    if(event.kind==='feedback'?!uuid(event.targetId):event.targetId!==null)fail();
    if(event.kind==='observe'){
      if(!integer(event.body.observedMs)||event.body.observedMs>PE_COURSE_DEFINITION.maxObservedIntervalMs||!['active','paused'].includes(event.body.mode)||!uuid(event.body.tabId)||!date(event.body.intervalEnd)||(event.body.intervalStart!==null&&!date(event.body.intervalStart)))fail();
    }else if(event.kind!=='complete'&&(typeof event.body.text!=='string'||event.body.text.trim().length<20||event.body.text.length>8000))fail();
  }
  validatePeCourseEvidence(state, fail);
}


// Treat RPC readback as an authority boundary too. A future SQL regression must
// not leak another learner's work or fabricate completion.
//
// Reading-first delivery: a learner never receives anything written by another learner.
// Five units carry a written assignment the assigned instructor reviews; every other unit
// is completed on observed time alone.
function validatePeCourseEvidence(state, fail) {
  const events = state.evidence;
  const byId = new Map(events.map(event => [event.id, event]));
  if (byId.size !== events.length) fail();
  const assignment = PE_DELIVERY_RULES.instructorReviewedAssignmentUnits.includes(state.cohort.unitId);
  // Final cases (8B, 8C): the learner records a written case response before completing;
  // nobody grades it and nobody but the learner and the assigned instructor sees it.
  const finalCase = PE_DELIVERY_RULES.finalCaseUnits.includes(state.cohort.unitId);
  const own = events.filter(event => event.actorId === state.actorId);
  const initial = own.find(event => event.kind === 'submit');
  const feedback = events.find(event => event.kind === 'feedback' && event.targetId === initial?.id);
  const completed = own.find(event => event.kind === 'complete');
  let observedMs = 0, revision = 0;
  const revisions = new Set();
  const uniqueTransitions = new Set();
  for (const event of events) {
    if (Date.parse(event.at) > Date.parse(state.serverAt)) fail();
    const revisionKey = `${event.actorId}:${event.revision}`;
    if (revisions.has(revisionKey)) fail();
    revisions.add(revisionKey);
    if (event.actorId === state.actorId) {
      if (event.revision !== revision + 1) fail();
      revision = event.revision;
      if (event.kind === 'observe') observedMs += event.body.observedMs;
    }
    if (state.role === 'student' && event.actorId !== state.actorId &&
      !(initial && event.kind === 'feedback' && event.targetId === initial.id)) fail();
    if ((event.kind === 'feedback' && !assignment) || (event.kind === 'submit' && !assignment && !finalCase)) fail();
    const bodyKeys = event.kind === 'observe' ? ['mode','tabId','observedMs','intervalStart','intervalEnd']
      : event.kind === 'complete' ? (assignment ? ['initialId','feedbackId'] : finalCase ? ['initialId'] : []) : ['text'];
    if (Object.keys(event.body).length !== bodyKeys.length || bodyKeys.some(k => !Object.hasOwn(event.body,k))) fail();
    if (event.kind === 'observe') {
      const end = Date.parse(event.body.intervalEnd), start = Date.parse(event.body.intervalStart);
      if (end !== Date.parse(event.at)) fail();
      if (event.body.observedMs === 0 ? event.body.intervalStart !== null : (
        event.body.mode !== 'active' || !Number.isFinite(start) || end <= start ||
        Math.abs((end - start) - event.body.observedMs) > 1
      )) fail();
      continue;
    }
    const key = event.kind === 'feedback' ? `${event.kind}:${event.targetId}` : `${event.kind}:${event.actorId}`;
    if (uniqueTransitions.has(key)) fail();
    uniqueTransitions.add(key);
    if (event.kind === 'feedback') {
      const target = byId.get(event.targetId);
      if (!target || target.sequence >= event.sequence || target.kind !== 'submit' ||
        event.actorId !== state.cohort.assignedInstructorId) fail();
    }
    if (event.kind === 'complete' && assignment) {
      const first = byId.get(event.body.initialId), review = byId.get(event.body.feedbackId);
      if (!first || first.kind !== 'submit' || first.actorId !== event.actorId || first.sequence >= event.sequence ||
        !review || review.kind !== 'feedback' || review.targetId !== first.id ||
        review.actorId !== state.cohort.assignedInstructorId || review.sequence >= event.sequence) fail();
    }
    if (event.kind === 'complete' && finalCase) {
      const first = byId.get(event.body.initialId);
      if (!first || first.kind !== 'submit' || first.actorId !== event.actorId || first.sequence >= event.sequence) fail();
    }
  }
  if (!Number.isSafeInteger(observedMs) || observedMs !== state.observedMs || revision !== state.revision) fail();
  if (state.receiptId !== null && (!byId.has(state.receiptId) || byId.get(state.receiptId).actorId !== state.actorId || byId.get(state.receiptId).revision !== state.revision)) fail();
  if (state.role === 'student') {
    const timeMet = observedMs >= state.cohort.plannedMs;
    const stage = completed ? 'complete'
      : (assignment || finalCase) && !initial ? (observedMs >= state.cohort.initialMinimumMs ? 'initial-submission' : 'observe')
      : assignment && !feedback ? 'awaiting-instructor'
      : timeMet ? 'ready-to-complete' : 'observe';
    if (state.stage !== stage || (initial && observedMs < state.cohort.initialMinimumMs) || (completed && !timeMet)) fail();
  } else if (own.some(event => event.kind !== 'feedback')) fail();
}

export function peCoursePublicError(error) {
  const code = error?.message;
  const status = ['student_auth_required','invalid_student_session','invalid_staff_session'].includes(code) ? 401
    : ['origin_not_allowed','pe_course_access_denied','staff_binding_required','staff_role_not_authorized','staff_mfa_required','staff_session_required','staff_step_up_required','fresh_action_authorization_required'].includes(code) ? 403
    : code === 'pe_course_invalid_request' ? 400
    : code === 'pe_course_disabled' ? 404
    : ['pe_course_delivery_paused','pe_course_window_closed','pe_course_observation_closed','pe_course_clock_regressed','pe_course_content_changed','pe_course_revision_conflict','pe_course_idempotency_conflict','pe_course_tab_conflict','pe_course_already_recorded','pe_course_observation_required','pe_course_not_assignment_unit','pe_course_assignment_required','pe_course_feedback_required','pe_course_readiness_required','pe_course_rocs_unavailable','pe_course_rocs_presentation_invalid','pe_course_checks_required','pe_course_checks_unavailable','pe_course_module_incomplete','pe_course_invalid_answers','pe_course_track_required','pe_course_track_not_started','pe_course_start_window_expired','pe_course_track_exceeds_offering'].includes(code) ? 409 : 503;
  return { status, body: { error: status === 503 ? 'pe_course_unavailable' : code } };
}
