// One intro video slot per PE unit, at most five minutes, through the existing Course video
// release pipeline. The unit works with no video.
import test from 'node:test';
import assert from 'node:assert/strict';
import {PE_VIDEO_SLOTS,PE_VIDEO_MAX_SECONDS,PE_VIDEO_COURSE_ID,peVideoSlot,peVideoDeliveries,peVideoWithheldReason} from '../config/nmls/pe-course-video.mjs';
import {PE_COURSE_UNITS} from '../config/nmls/pe-course-definition.mjs';
import {peUnitVideo} from '../netlify/functions/_lib/nmls-pe-video.mjs';
import {assertPeVideoDuration} from '../netlify/functions/_lib/video-console.mjs';

const slot=peVideoSlot('3A');
const placed=over=>({assetKey:'pe-3a-intro',courseId:slot.courseId,deliveryId:slot.deliveryId,screenId:slot.screenId,durationSeconds:240,streamUid:'a'.repeat(32),captionsLanguage:'en',transcript:'Reviewed transcript.',...over});
const withCallouts=s=>({...s,callouts:['Reviewed call-out.']});

test('25 slots, one per unit, each capped at five minutes, placed per module',()=>{
 assert.equal(PE_VIDEO_MAX_SECONDS,300);assert.equal(PE_VIDEO_SLOTS.length,25);
 assert.deepEqual(PE_VIDEO_SLOTS.map(s=>s.unit),PE_COURSE_UNITS.map(u=>u.unit));
 assert.equal(new Set(PE_VIDEO_SLOTS.map(s=>s.screenId)).size,25);
 assert.ok(PE_VIDEO_SLOTS.every(s=>s.maxSeconds===300&&s.courseId===PE_VIDEO_COURSE_ID&&s.callouts.length===0));
 const deliveries=peVideoDeliveries();assert.equal(deliveries.length,8);assert.equal(deliveries.flatMap(d=>d.blocks[0].screens).length,25);
});

test('a placed video is withheld unless every condition holds',()=>{
 assert.equal(peVideoWithheldReason(slot,null),'not_released');
 assert.equal(peVideoWithheldReason(withCallouts(slot),placed({screenId:'3b-intro'})),'placement_mismatch');
 assert.equal(peVideoWithheldReason(withCallouts(slot),placed({durationSeconds:301})),'over_five_minutes');
 assert.equal(peVideoWithheldReason(withCallouts(slot),placed({durationSeconds:300})),null);
 assert.equal(peVideoWithheldReason(withCallouts(slot),placed({transcript:' '})),'transcript_missing');
 assert.equal(peVideoWithheldReason(withCallouts(slot),placed({captionsLanguage:null})),'captions_missing');
 assert.equal(peVideoWithheldReason(slot,placed()),'callouts_missing','No call-outs until the script is reviewed');
});

test('the unit carries on without a video; a lookup failure is not an error',async()=>{
 const none=await peUnitVideo('3A',{lookup:async()=>null,sign:async()=>assert.fail('never signs')});
 assert.deepEqual(none,{unitId:'3A',released:false,withheld:'not_released',maxSeconds:300});
 assert.equal((await peUnitVideo('3A',{lookup:async()=>{throw new Error('db down');}})).withheld,'lookup_unavailable');
 assert.equal((await peUnitVideo('3A',{lookup:async()=>placed({durationSeconds:400}),sign:async()=>assert.fail('never signs')})).withheld,'over_five_minutes');
 await assert.rejects(()=>peUnitVideo('9Z'),/invalid_request/);
});

test('the admin pipeline refuses to place a PE asset over five minutes',()=>{
 assert.doesNotThrow(()=>assertPeVideoDuration({course_id:PE_VIDEO_COURSE_ID,duration_seconds:300}));
 for(const d of [301,0,null,undefined])assert.throws(()=>assertPeVideoDuration({course_id:PE_VIDEO_COURSE_ID,duration_seconds:d}),/pe_video_over_five_minutes/);
 assert.doesNotThrow(()=>assertPeVideoDuration({course_id:'other-course',duration_seconds:3600}),'Other courses keep their own limits');
});
