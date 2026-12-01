import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { collectSitemapUrls, generateSitemap } from '../scripts/generate-sitemap.mjs';

const root = new URL('../', import.meta.url);
const read = file => fs.readFileSync(new URL(file, root), 'utf8');

test('the production sitemap includes every state and public catalog course', () => {
  const xml = read('dist/sitemap.xml');
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const expected = collectSitemapUrls(fileURLToPath(new URL('dist/', root)));
  assert.deepEqual(urls, expected);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const states = JSON.parse(read('dist/data/state-registry.json')).states;
  assert.equal(states.length, 51);
  for (const state of states) {
    const slug = state.state_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    assert.ok(urls.includes(`https://statecourse.com/real-estate/${slug}/`), state.state_name);
  }
  const catalog = JSON.parse(read('dist/data/course-catalog.json'));
  for (const course of catalog.categories.flatMap(c => c.programs ?? []).flatMap(p => p.courses ?? [])) {
    if (course.route?.startsWith('/real-estate/')) {
      assert.ok(urls.includes('https://statecourse.com' + course.route), course.route);
    }
  }
  assert.match(read('dist/robots.txt'), /^Sitemap: https:\/\/statecourse\.com\/sitemap\.xml$/m);
  assert.ok(urls.every(url => !/\/(student|admin|staff|api|content|data|enroll|payment)\//.test(url)));
});

test('new public pages are included; private, noindex, redirect and duplicate pages are excluded', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'statecourse-sitemap-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const pages = {
    'index.html': '<title>Home</title>',
    'real-estate/new-state/index.html': '<title>New state</title>',
    'mortgage/new-course/index.html': '<title>New course</title>',
    'student/review-exams/index.html': '<title>Protected exam</title>',
    'admin/index.html': '<title>Admin</title>',
    'content/lesson/index.html': '<title>Lesson</title>',
    'phone-notification-form/index.html': '<title>Internal form</title>',
    'mortgage/draft/index.html': "<meta content='noindex, follow' name='robots'>",
    'mortgage/hidden/index.html': '<meta NAME="googlebot" CONTENT="none">',
    'mortgage/old/index.html': '<meta content="0;url=/mortgage/" http-equiv="refresh">',
    'mortgage/duplicate/index.html': '<link href="/mortgage/new-course/" rel="canonical">',
  };
  for (const [file, html] of Object.entries(pages)) {
    fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
    fs.writeFileSync(path.join(directory, file), html);
  }
  assert.deepEqual(generateSitemap(directory), [
    'https://statecourse.com/',
    'https://statecourse.com/mortgage/new-course/',
    'https://statecourse.com/real-estate/new-state/',
  ]);
});
