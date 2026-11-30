import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

const page = file => readFileSync(new URL('../public/statecourse/student/nmls-demo/' + file, import.meta.url), 'utf8');
const html = page('index.html');
const controller = page('demo.mjs');

test('all four official ROCS V4 pages are readable in the initial HTML before agreement', () => {
  const { document } = parseHTML(html);
  const rules = document.querySelector('#rules');
  assert.equal(rules.hidden, true, 'the page waits for the server to authorize the demo');
  assert.equal(document.getElementById('ruleReader').hasAttribute('open'), true);
  assert.equal(rules.querySelector('object, iframe, embed'), null);
  const pages = [...rules.querySelectorAll('#rocsDocument .rocs-page')];
  // Normalized page text from the official PDF (SHA-256 571f651c690988c9b5e0c7c5c698a708604a66b43a500a7e9217d33214d3fc55).
  // HTML list markers take the place of the printed bullet and number glyphs.
  const expected = [
    '26dc62ad78a505771d5c0b919dd3533c67a1ba408f33993ec9a9575d208e720f',
    '9662a615eede979c65c0e3d2c8a5a8a63dddb1f48133f3bc0dbd0c2aabcebf82',
    'afbdbfcc30a4ca155ebcbcb0530681ec2063d92c9e144025ea314c1ac80efff0',
    '3378702e7ca72e06f8856c73d43927dec317173af31584dfcb785b0c205657ac',
  ];
  assert.deepEqual(pages.map(p => createHash('sha256').update(p.textContent.trim().replace(/\s+/g, ' ')).digest('hex')), expected);
  assert.deepEqual([...rules.querySelectorAll('#rocsDocument, #consent')].map(el => el.id), ['rocsDocument', 'consent']);
  assert.equal(rules.querySelectorAll('#rocsDocument ol > li').length, 10);
});

function fixture(acceptedInitially, failLaunch = false, accessResponse, guideReadInitially = acceptedInitially) {
  const { document, window } = parseHTML(html);
  const steps = [{ name: 'Begin', verified: false }];
  const calls = [], redirects = [];
  let accepted = acceptedInitially, guideRead = guideReadInitially;
  const fetch = async (_url, { body }) => {
    const input = JSON.parse(body);
    calls.push(input.action);
    const override = accessResponse?.(input.action);
    if (override) return override;
    if (input.action === 'accept') {
      assert.equal(input.agreed, !accepted);
      assert.equal(input.version, '4');
      assert.equal(input.instructionsReadVersion, '2026-11-30');
      accepted = true; guideRead = true;
    }
    if (input.action === 'launch') {
      assert.equal(input.step, 'Begin');
      assert.ok(accepted && guideRead);
      return failLaunch ? Response.json({ error: 'biosig_launch_unavailable' }, { status: 502 }) :
        Response.json({ redirect: 'https://sandbox.verifyexpress.com/example' });
    }
    return Response.json({ acceptedAt: accepted ? '2026-11-30' : null, instructionsRequired: !guideRead, next: 'Begin', steps, lessons: null });
  };
  vm.runInNewContext(controller, { document, window, fetch, location: {
    assign: value => redirects.push(value), replace: value => redirects.push(value) } });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const load = async () => { window.dispatchEvent(new window.Event('pageshow')); await settle(); };
  const agree = async (checked, readGuide = checked) => {
    document.getElementById('agree').checked = checked;
    document.getElementById('guideAgree').checked = readGuide;
    document.getElementById('consent').dispatchEvent(new window.Event('submit', { cancelable: true }));
    await settle();
  };
  return { document, calls, redirects, load, agree };
}

test('both explicit acknowledgments are required before Begin; watching the video is optional', async () => {
  const f = fixture(false);
  await f.load();
  assert.equal(f.document.getElementById('rules').hidden, false);
  assert.equal(f.document.getElementById('guideReader').hasAttribute('open'), true);
  assert.equal(f.document.querySelector('#biosigGuide ol').children.length, 3);
  assert.equal(f.document.querySelector('#biosigGuide a[href*="vimeo.com"]').textContent, 'Watch the enrollment video (optional)');
  assert.equal(f.document.querySelector('#consent button').disabled, true);
  await f.agree(false, true);
  await f.agree(true, false);
  assert.deepEqual(f.calls, ['status']);
  await f.agree(true);
  assert.deepEqual(f.calls, ['status', 'accept', 'launch']);
  assert.equal(f.redirects.length, 1);
});

test('a learner who already accepted the rules sees the guide on its own', async () => {
  const f = fixture(true, false, null, false);
  await f.load();
  assert.equal(f.document.getElementById('rulesAcknowledgment').hidden, true);
  assert.equal(f.document.getElementById('guideStep').hidden, false);
  await f.agree(false, true);
  assert.deepEqual(f.calls, ['status', 'accept', 'launch']);
});

test('old demonstration bookmarks lead other accounts to their assigned course, and guests to sign-in', async () => {
  for (const [code, expected] of [[403, '/student/nmls-course/'], [401, '/student/sign-in/?return_to=%2Fstudent%2Fnmls-course%2F']]) {
    const f = fixture(false, false, () => Response.json({ error: 'demo_access_restricted' }, { status: code }));
    await f.load();
    assert.deepEqual(f.calls, ['status']);
    assert.deepEqual(f.redirects, [expected]);
    for (const id of ['rules','checkpoints','demoNote']) assert.equal(f.document.getElementById(id).hidden, true);
  }
});

test('returning students and a failed launch keep the current action accessible with the list folded', async () => {
  const f = fixture(true);
  await f.load();
  assert.deepEqual(f.calls, ['status']);
  assert.equal(f.document.getElementById('launch').hidden, false);
  assert.equal(f.document.getElementById('ruleReader').hasAttribute('open'), false);
  assert.equal(f.document.getElementById('rules').hidden, false, 'the accepted rules are still available to reread');
  const guide = f.document.getElementById('guideReader');
  assert.equal(guide.hasAttribute('open'), false);
  assert.equal(guide.closest('[hidden]'), null, 'returning learners can reopen the guide in the same page without a new acknowledgment');
  assert.equal(f.document.querySelector('#checkpoints details').hasAttribute('open'), false);
  assert.ok(!f.document.querySelector('#checkpoints details').contains(f.document.getElementById('launch')));
  const retry = fixture(false, true);
  await retry.load();
  await retry.agree(true);
  assert.equal(retry.document.getElementById('consent').hidden, true);
  assert.equal(retry.document.getElementById('launch').disabled, false);
  assert.equal(retry.document.getElementById('launch').hidden, false);
  assert.equal(retry.redirects.length, 0);
});

test('a D5 refusal and a gateway HTML or XML response both show the course contact and leave Begin available', async () => {
  for (const launchResponse of [
    () => Response.json({ error: 'biosig_course_configuration_invalid' }, { status: 409 }),
    () => new Response('<!DOCTYPE html><title>Gateway error</title>', { status: 502 }),
    () => new Response('<SSO_RESPONSE><MESSAGE>Unexpected value D5 fails validation</MESSAGE></SSO_RESPONSE>', { status: 200 }),
  ]) {
    const f = fixture(false, false, action => action === 'launch' ? launchResponse() : null);
    await f.load(); await f.agree(true);
    assert.equal(f.document.getElementById('status').textContent, 'Please contact StateCourse. This course has been misconfigured.');
    assert.equal(f.document.getElementById('courseContact').hidden, false);
    assert.equal(f.document.getElementById('identityHelp').hidden, true);
    assert.equal(f.document.querySelector('#courseContact a').getAttribute('href'), 'mailto:support@statecourse.com');
    assert.equal(f.document.getElementById('launch').disabled, false);
    assert.equal(f.document.getElementById('launch').textContent, 'Start BioSig-ID · Begin');
    assert.deepEqual(f.redirects, []);
  }
});

test('a student can reach the NMLS identity help desk before Begin, on return, and after a verification problem', async () => {
  const help = 'https://mortgage.nationwidelicensingsystem.org/knowledge/Products/nmls/stateresourcecenter/SitePages/BioSig-ID-Help.aspx';
  const f = fixture(false, false, action => action === 'launch'
    ? Response.json({ error: 'biosig_request_declined' }, { status: 409 }) : null);
  await f.load();
  const panel = f.document.getElementById('identityHelp');
  assert.equal(panel.hidden, false); assert.equal(panel.querySelector('a').getAttribute('href'), help);
  assert.match(panel.textContent, /password resets/);
  await f.agree(true);
  assert.equal(panel.hidden, false); assert.equal(f.document.getElementById('courseContact').hidden, true);
  assert.match(f.document.getElementById('status').textContent, /NMLS BioSig-ID Help Desk/);
  const returning = fixture(true); await returning.load();
  assert.equal(returning.document.getElementById('guideReader').hasAttribute('open'), false);
  assert.equal(returning.document.getElementById('identityHelp').hidden, false);
  assert.equal(returning.document.getElementById('identityHelp').closest('details'), null);
});
