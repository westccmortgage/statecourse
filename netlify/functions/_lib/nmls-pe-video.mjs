// Server side of the PE unit video slot. Reads the admin console's released-video view for the
// unit's placement target and issues a short-lived signed Cloudflare Stream URL. Access is
// decided before this runs, by the PE course SQL (roster, entry prerequisites, the learner's
// own track and the delivery policy), never by an enrollment row.
import { peVideoSlot, peVideoWithheldReason } from '../../../config/nmls/pe-course-video.mjs';

const TOKEN_LIFETIME_SECONDS = 300;

export async function lookupPlacedPeVideo(slot) {
  const { dbRequest } = await import('./db.mjs');
  const q = encodeURIComponent;
  const placed = (await dbRequest(`console_video_delivery?course_id=eq.${q(slot.courseId)}&delivery_id=eq.${q(slot.deliveryId)}&screen_id=eq.${q(slot.screenId)}&select=asset_key,course_id,delivery_id,screen_id,duration_seconds,stream_uid,captions_language&limit=2`)) || [];
  if (placed.length !== 1) return null;
  const row = placed[0];
  const text = (await dbRequest(`video_assets?asset_key=eq.${q(row.asset_key)}&select=transcript_text&limit=1`))?.[0]?.transcript_text ?? null;
  return { assetKey: row.asset_key, courseId: row.course_id, deliveryId: row.delivery_id, screenId: row.screen_id,
    durationSeconds: Number(row.duration_seconds), streamUid: row.stream_uid, captionsLanguage: row.captions_language || null, transcript: text };
}

export async function signPeVideo(placed) {
  const { signStreamToken } = await import('./stream-delivery.mjs');
  const env = name => { const v = String(process.env[name] || '').trim(); if (!v) throw new Error('pe_video_unavailable'); return v; };
  if (!/^[a-f0-9]{32}$/i.test(placed.streamUid || '')) throw new Error('pe_video_unavailable');
  const customer = env('CLOUDFLARE_STREAM_CUSTOMER_CODE');
  if (!/^[a-z0-9]+$/i.test(customer)) throw new Error('pe_video_unavailable');
  const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS;
  const token = await signStreamToken(placed.streamUid, env('CLOUDFLARE_STREAM_KEY_ID'), env('CLOUDFLARE_STREAM_SIGNING_JWK'), expiresAt);
  return { iframeUrl: `https://customer-${customer}.cloudflarestream.com/${token}/iframe?autoplay=false&preload=metadata&defaultTextTrack=en`, expiresAt: new Date(expiresAt * 1000).toISOString() };
}

// Returns what the unit page may show. A missing, unreleased or non-conforming video is not an
// error: the unit continues with reading, checks and its case.
export async function peUnitVideo(unitId, { lookup = lookupPlacedPeVideo, sign = signPeVideo } = {}) {
  const slot = peVideoSlot(unitId);
  if (!slot) throw new Error('pe_course_invalid_request');
  let placed = null;
  try { placed = await lookup(slot); } catch { return { unitId, released: false, withheld: 'lookup_unavailable', maxSeconds: slot.maxSeconds }; }
  const withheld = peVideoWithheldReason(slot, placed);
  if (withheld) return { unitId, released: false, withheld, maxSeconds: slot.maxSeconds };
  const signed = await sign(placed);
  return { unitId, released: true, withheld: null, maxSeconds: slot.maxSeconds, assetKey: placed.assetKey, durationSeconds: placed.durationSeconds,
    iframeUrl: signed.iframeUrl, expiresAt: signed.expiresAt, captions: ['en'], callouts: [...slot.callouts], transcript: placed.transcript };
}
