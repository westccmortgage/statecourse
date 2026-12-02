// One instructor intro video slot per PE unit (reading-first model, owner decision 2026-12-01;
// docs/nmls-pe/video-plan.md). Each slot is a placement target in the existing admin Course
// video release pipeline (13 conditions: config/course-screen-index.mjs and
// netlify/functions/_lib/video-console.mjs). A unit works fully with no released video.
//
// Functional Specification v17, 4.3.5: each video segment is five minutes or less and carries
// on-screen text call-outs for its key points. The call-outs below are shown beside the video
// as its text equivalent. They are written from the reviewed script of each video, so they
// stay empty until that script exists; a placed video is not shown until its call-outs are
// filled in here (no regulatory statement enters through this file before review).
import { PE_COURSE_DEFINITION, PE_COURSE_UNITS } from './pe-course-definition.mjs';
import { PE_DELIVERY_RULES } from './pe-delivery-model.mjs';

export const PE_VIDEO_COURSE_ID = PE_COURSE_DEFINITION.id;
export const PE_VIDEO_MAX_SECONDS = PE_DELIVERY_RULES.maxVideoSegmentSeconds;

const freeze = v => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };

export const PE_VIDEO_SLOTS = freeze(PE_COURSE_UNITS.map(unit => ({
  unit: unit.unit, module: unit.module, title: unit.title,
  courseId: PE_VIDEO_COURSE_ID, deliveryId: unit.module, screenId: `${unit.unit.toLowerCase()}-intro`,
  suggestedAssetKey: `pe-${unit.unit.toLowerCase()}-intro`,
  maxSeconds: PE_VIDEO_MAX_SECONDS,
  callouts: [],
})));

export const peVideoSlot = unitId => PE_VIDEO_SLOTS.find(slot => slot.unit === unitId) || null;

// Block-map shape read by config/course-screen-index.mjs: one delivery per module, one
// instruction screen per unit intro.
export function peVideoDeliveries() {
  return [...new Set(PE_VIDEO_SLOTS.map(s => s.module))].map(module => ({
    courseId: PE_VIDEO_COURSE_ID, moduleId: module, version: PE_COURSE_DEFINITION.version,
    blocks: [{ id: module, screens: PE_VIDEO_SLOTS.filter(s => s.module === module).map((s, i) => ({ id: s.screenId, sequence: i + 1, title: `${s.unit} intro: ${s.title}`, type: 'instruction' })) }],
  }));
}

// Whether a placed video may be shown in its unit. Anything missing withholds the video and
// the unit carries on with reading, checks and its case.
export function peVideoWithheldReason(slot, placed) {
  if (!slot) return 'unknown_unit';
  if (!placed) return 'not_released';
  if (placed.courseId !== slot.courseId || placed.deliveryId !== slot.deliveryId || placed.screenId !== slot.screenId) return 'placement_mismatch';
  if (!Number.isFinite(placed.durationSeconds) || placed.durationSeconds <= 0 || placed.durationSeconds > slot.maxSeconds) return 'over_five_minutes';
  if (typeof placed.transcript !== 'string' || !placed.transcript.trim()) return 'transcript_missing';
  if (placed.captionsLanguage !== 'en') return 'captions_missing';
  if (!slot.callouts.length) return 'callouts_missing';
  return null;
}
