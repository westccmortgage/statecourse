import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://statecourse.com';
// Only public information and practice pages belong in search results. In particular,
// never discover URLs by walking student, staff, admin, content or data directories.
const PUBLIC_SECTIONS = new Set([
  'about', 'accessibility', 'approvals', 'blog', 'continuing-education', 'courses',
  'exam-prep', 'free-practice', 'get-licensed', 'mortgage', 'pricing', 'privacy',
  'real-estate', 'resources', 'state-requirements', 'terms',
]);

function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
    .map(([, name, double, single, bare]) => [name.toLowerCase(), double ?? single ?? bare]));
}

function isIndexable(html, url) {
  for (const tag of html.match(/<(?:meta|link)\b[^>]*>/gi) ?? []) {
    const attr = attributes(tag);
    if (['robots', 'googlebot', 'bingbot'].includes(attr.name?.toLowerCase()) &&
        /\b(noindex|none)\b/i.test(attr.content ?? '')) return false;
    if (attr['http-equiv']?.toLowerCase() === 'refresh') return false;
    if (attr.rel?.toLowerCase().split(/\s+/).includes('canonical') && attr.href &&
        new URL(attr.href.replaceAll('&amp;', '&'), url).href !== url) return false;
  }
  return true;
}

export function collectSitemapUrls(publishRoot) {
  const urls = [];
  function visit(directory, relative = '') {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      const route = relative + entry.name;
      if (entry.isDirectory()) {
        if (relative || PUBLIC_SECTIONS.has(entry.name)) visit(file, route + '/');
      } else if (entry.isFile() && entry.name === 'index.html') {
        const url = new URL('/' + relative, ORIGIN).href;
        if (isIndexable(fs.readFileSync(file, 'utf8'), url)) urls.push(url);
      }
    }
  }
  visit(publishRoot);
  if (!urls.includes(ORIGIN + '/')) throw new Error('Sitemap is missing the public homepage.');
  return [...new Set(urls)].sort();
}

const xmlEscape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

export function generateSitemap(publishRoot) {
  const urls = collectSitemapUrls(publishRoot);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(url => `  <url><loc>${xmlEscape(url)}</loc></url>`).join('\n') +
    '\n</urlset>\n';
  fs.writeFileSync(path.join(publishRoot, 'sitemap.xml'), xml);
  return urls;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const urls = generateSitemap(path.resolve(process.argv[2] || 'dist'));
  console.log(`Generated sitemap.xml with ${urls.length} public URLs.`);
}
