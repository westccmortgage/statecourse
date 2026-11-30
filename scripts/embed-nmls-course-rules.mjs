import { readFileSync, writeFileSync } from 'node:fs';

// Both entrances present the same complete V4 text, including with PDF viewers disabled.
const source = readFileSync('public/statecourse/student/nmls-instructions/index.html', 'utf8');
const article = source.match(/<article id="rocsDocument"[^>]*>[\s\S]*?<\/article>/)?.[0];
if (!article || (article.match(/class="rocs-page"/g) || []).length !== 4) throw Error('Incomplete NMLS Rules of Conduct');
const target = 'dist/student/nmls-course/index.html';
const template = readFileSync(target, 'utf8');
const marker = '<!-- COURSE_ROCS_V4_TEXT -->';
if (template.split(marker).length !== 2) throw Error('Missing course rules placement');
const guide = source.match(/<article id="biosigGuide"[^>]*>[\s\S]*?<\/article>/)?.[0];
const guideMarker = '<!-- BIOSIG_ENROLLMENT_GUIDE -->';
if (!guide || template.split(guideMarker).length !== 2) throw Error('Missing BioSig-ID enrollment instructions');
writeFileSync(target, template.replace(marker, () => article).replace(guideMarker, () => guide));
