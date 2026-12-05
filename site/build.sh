#!/usr/bin/env bash
set -euo pipefail

node scripts/generate-national-platform.mjs
node scripts/generate-console-course-evidence.mjs
node scripts/generate-learning-coach-library.mjs

rm -rf dist
mkdir -p dist/content/curriculum dist/content/reference dist/content/california

cp -R public/statecourse/. dist/
node scripts/embed-nmls-course-rules.mjs
cp dist/student/course/index.html dist/student-course.html
# Visit counting is added to the built public pages only; see the script for what is excluded.
node scripts/inject-site-analytics.mjs dist
test -f dist/analytics.js
test -f dist/analytics.css

if [[ -d virginia/curriculum ]]; then
  cp virginia/curriculum/module-*.md dist/content/curriculum/
  cp virginia/submission/60-hour-timed-course-outline.md dist/content/reference/
  cp virginia/student/student-guide.md dist/content/reference/
  cp virginia/regulatory/compliance-baseline.md dist/content/reference/
fi

for course in \
  ca-real-estate-principles-45-v1 \
  ca-real-estate-practice-45-v1 \
  ca-mortgage-loan-brokering-lending-45-v1
do
  mkdir -p "dist/content/california/${course}"
  cp "california/${course}/curriculum/"lesson-*.md "dist/content/california/${course}/"
done

test -f dist/index.html
test -f dist/app.js
test -f dist/content/curriculum/module-01.md
test -f dist/content/curriculum/module-15.md
# 60 hour headings across the fifteen Course Day files, or the student portal will refuse to load.
test "$(grep -h '^## Hour' dist/content/curriculum/module-*.md | wc -l)" -eq 60
test -f dist/data/state-registry.json
test -f dist/real-estate/virginia/pre-license/principles-and-practices/index.html
test -f dist/real-estate/maine/pre-license/sales-agent/index.html
test -f dist/real-estate/wisconsin/pre-license/salesperson/index.html
test -f dist/real-estate/missouri/pre-license/salesperson-pre-exam/index.html
test -f dist/real-estate/missouri/pre-license/real-estate-practice/index.html
test -f dist/real-estate/oklahoma/pre-license/basic/index.html
test -f dist/data/launch-course-frameworks.json
test -f dist/enroll/index.html
test -f dist/admin/payments/index.html
test -f dist/admin/ai/index.html
test -f dist/admin/ai/ai-admin.js
test -f dist/admin/michigan-course/index.html
test -f dist/admin/michigan-course/michigan-course.js
test -f dist/admin/michigan-review/index.html
test -f dist/admin/michigan-review/michigan-review.js
# Which commit is actually serving. Netlify sets COMMIT_REF and BRANCH during a build;
# locally they are absent and the file says so rather than guessing. This is the only way
# to answer "what is deployed" from the deployed thing itself instead of from a dashboard.
mkdir -p dist/admin/console
cat > dist/admin/console/build.json <<BUILDJSON
{
  "commit": "${COMMIT_REF:-local-build}",
  "branch": "${BRANCH:-$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)}",
  "context": "${CONTEXT:-local}",
  "builtAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
BUILDJSON

test -f dist/admin/console/build.json
test -f dist/admin/console/index.html
test -f dist/admin/console/console.js
test -f dist/admin/console/console.css
test -f dist/ai/index.html
test -f dist/ai/plans/index.html
test -f dist/ai/plans/plans.js
test -f dist/student/ai-account.js
test -f dist/student/index.html
test -f dist/student/sign-in/index.html
test -f dist/student/google-signin.css
test -f dist/student/register/index.html
test -f dist/student/register/student-register.js
test -f dist/student/student-portal.js
test -f dist/student/nmls-training/index.html
test -f dist/student/nmls-training/nmls-training.css
test -f dist/student/nmls-training/nmls-training.mjs
test -f dist/student/nmls-training/training-client.mjs
test -f dist/student/free-training/index.html
test -f dist/student/nmls-course/index.html
test -f dist/student/nmls-course/nmls-course.mjs
test -f dist/student/nmls-course/checkpoint-flow.mjs
test -f dist/student/nmls-review/lesson-markdown.mjs
test -f dist/student/nmls-review/question-presentation.mjs
test -f dist/student/pe-readiness/index.html
test -f dist/student/pe-readiness/readiness.mjs
test -f dist/student/pe-readiness/readiness.css
test -f dist/admin/pe-course-setup/index.html
test -f dist/admin/pe-course-setup/setup.mjs
test -f dist/student/pe-course/ask-instructor.mjs
! test -d dist/nmls
! test -d dist/content/nmls
test -f dist/student/course/index.html
test -f dist/student/course/student-course.js
test -f dist/student/michigan-course/index.html
test -f dist/student/michigan-course/michigan-course.js
test -f dist/student/course/blocks/index.html
test -f dist/student/course/blocks/block-player.js
test -f dist/student/course/blocks/block-player.css
test -f dist/student/course/blocks/lesson-markdown.mjs
test -f dist/student/course/blocks/course-video.mjs
test -f dist/student/course/blocks/document-lab.mjs
test -f dist/student/design-tokens.css
test -f dist/fonts/fonts.css
test -f dist/media/hero-columns.webp
test -f dist/fonts/Inter-var-latin.woff2
test -f dist/fonts/PlayfairDisplay-var-latin.woff2
test -f dist/student-course.html
test -f dist/get-licensed/index.html
test -f dist/state-requirements/index.html
test -f dist/exam-prep/index.html
test -f dist/continuing-education/index.html
test -f dist/mortgage/index.html
test -f dist/service-area.js
test -f dist/approvals/index.html
test -f dist/student/final-exam/index.html
test -f dist/student/final-exam/final-exam.js
test -f dist/student/final-exam/final-exam.css
test -f dist/real-estate/california/index.html
test -f dist/real-estate/california/pre-license/index.html
test -f dist/real-estate/california/pre-license/principles/index.html
test -f dist/real-estate/california/pre-license/practice/index.html
test -f dist/real-estate/california/pre-license/mortgage-loan-brokering-and-lending/index.html
test -f dist/real-estate/district-of-columbia/index.html
# Texas Law of Agency curriculum, so its lessons resolve for a student the way California's
# do. The frozen module files are the same ones the content freeze hashes.
mkdir -p dist/content/texas/tx-law-of-agency-30-v1
cp texas/tx-law-of-agency-30-v1/curriculum/module-*.md dist/content/texas/tx-law-of-agency-30-v1/
test -f dist/content/texas/tx-law-of-agency-30-v1/module-01.md
test -f dist/content/texas/tx-law-of-agency-30-v1/module-12.md
test "$(ls dist/content/texas/tx-law-of-agency-30-v1/module-*.md | wc -l)" -eq 12

test -f dist/content/california/ca-real-estate-principles-45-v1/lesson-15.md
test -f dist/content/california/ca-real-estate-practice-45-v1/lesson-15.md
test -f dist/content/california/ca-mortgage-loan-brokering-lending-45-v1/lesson-15.md
test -f dist/media/statecourse-intro.mp4
test -f dist/media/statecourse-intro-poster.webp
test -f dist/media/statecourse-intro.vtt
test -f dist/data/homepage-video.json

node -e 'const r=require("./dist/data/state-registry.json"); if(r.states.length!==51) process.exit(1); for(const c of ["VA","ME","WI","MO","OK","AZ","WA","PA","NC","CO","CA"]) if(r.states.find(s=>s.state_code===c)?.public_status!=="In Development") process.exit(1)'
node -e 'const c=require("./dist/data/course-catalog.json"); const courses=c.categories[0].programs.flatMap(p=>p.courses); for(const id of ["ca-real-estate-principles-45","ca-real-estate-practice-45","ca-mortgage-loan-brokering-lending-45"]) if(!courses.find(x=>x.course_id===id)) process.exit(1)'
# Executable privacy gates: a negated grep alone is exempt from shell errexit.
node scripts/verify-nmls-public-artifact.mjs dist
node --test tests/no-answer-key-published.test.mjs
! find dist -type f -print | grep -Eq 'final-exam-bank|answer-key'
! grep -rlq 'correctChoice' dist
! grep -rlq 'FINAL_EXAM_BANKS' dist
# The three checks above all miss a bundle: a build step once copied the whole california/
# tree into one published JSON file, whose NAME matched no pattern and whose CONTENT was
# prose markdown containing neither correctChoice nor FINAL_EXAM_BANKS. These catch the
# answer-key material by what it says rather than by where it lives or what it is called.
! grep -rlq 'instructor version and answer key' dist
! grep -rlq 'Items, with the material reference for each answer' dist
! grep -rlq '__statecourse_private_export' dist
# Virginia's secure final bank lives in virginia/assessments and is never copied. Prove it.
! grep -rlq 'secure-final-bank' dist
! test -e dist/content/curriculum/secure-final-bank-t01-t13.md

# Generate from the finished public pages so new states and course pages stay discoverable.
node scripts/generate-sitemap.mjs dist
test -s dist/sitemap.xml
test -f dist/robots.txt
