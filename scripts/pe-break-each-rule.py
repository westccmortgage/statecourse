#!/usr/bin/env python3
# Break each SAFE PE rule once and show that a test fails (owner rule: green tests alone are
# not proof). Each mutation is applied to one file, the named test runs, the file is restored.
# Needs the PE test environment (PE_PGLITE_MODULE, PE_JSDOM_MODULE) and a built dist/.
# Usage: python3 scripts/pe-break-each-rule.py [results.json]
import subprocess,shutil,os,sys,json
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
if not os.environ.get('PE_PGLITE_MODULE'): sys.exit('PE_PGLITE_MODULE required: without it the database tests skip and nothing is proven')
W='database/drafts/pe-course-workbench.sql';F='database/drafts/pe-final-assessment.sql'
S='netlify/functions/_lib/nmls-pe-course-service.mjs'
M=[
 ('Section checks gate unit completion',W,"then raise exception 'pe_course_checks_required'; end if;","then null; end if;",'tests/pe-course-checks.test.mjs','graded on the server'),
 ('Quiz opens only after the module is complete',W,"raise exception 'pe_course_module_incomplete'","null",'tests/pe-course-checks.test.mjs','graded on the server'),
 ('Quiz pass mark 70 percent (answer-key SQL)','database/drafts/pe-course-check-items.sql',",100,70);",",100,50);",'tests/pe-course-checks.test.mjs',None),
 ('Quiz rationales withheld on a failed attempt',S,"rationales:o.passed?","rationales:true?",'tests/pe-course-checks.test.mjs','graded on the server'),
 ('Track lengths 5/10/14 only',W,"input->>'trackDays' not in ('5','10','14')","input->>'trackDays' not in ('5','7','10','14')",'tests/pe-course-onboarding.test.mjs','track length'),
 ('Notice written with the learner record','database/drafts/pe-course-instructor-notices.sql',"if pe_course_assignment_unit(c.unit_id) or pe_course_case_unit(c.unit_id) then","if false then",'tests/pe-course-notices.test.mjs','notify the assigned'),
 ('Start within 30 days of purchase',W,"if now_at>=track.start_by then raise exception 'pe_course_start_window_expired';end if;","",'tests/pe-course-onboarding.test.mjs','within 30 days'),
 ('Track never past the offering',W,"raise exception 'pe_course_track_exceeds_offering'","null",'tests/pe-course-onboarding.test.mjs','past the offering'),
 ('Course closes at the end of the track',W,"if now_at<track.started_at or now_at>=track.ends_at then raise exception 'pe_course_window_closed';end if;","",'tests/pe-course-onboarding.test.mjs','past the offering'),
 ('Final: 8 module quizzes',F,"(e->>'moduleQuizzesPassed')::integer<>8","(e->>'moduleQuizzesPassed')::integer<7",'tests/pe-final-assessment.test.mjs','SQL lifecycle'),
 ('Final: only the assigned instructor reviews count',F,"f.actor_id=roster.assigned_instructor_id","true",'tests/pe-final-assessment.test.mjs','SQL lifecycle'),
 ('Final: 5 reviewed assignments',F,"if (e->>'assignmentsReviewed')::integer<>5 then holds:=holds||'\"assignments_required\"'::jsonb;end if;","",'tests/pe-final-assessment.test.mjs','SQL lifecycle'),
 ('Final: 2 final cases',F,"if (e->>'finalCasesDone')::integer<>2 then holds:=holds||'\"final_cases_required\"'::jsonb;end if;","",'tests/pe-final-assessment.test.mjs','SQL lifecycle'),
 ('Final: remediation quiz passed after the result',F,"and q.passed and q.submitted_at>current_attempt.graded_at","and q.passed",'tests/pe-final-assessment.test.mjs','SQL lifecycle'),
 ('Final: exam closes by the learner track end',F,"closes_at:=case when p_role='student' then least(roster.closes_at,track.ends_at) else roster.closes_at end;","closes_at:=roster.closes_at;",'tests/pe-final-assessment.test.mjs','SQL lifecycle'),
 ('Final: eligibility readback must carry its holds','netlify/functions/_lib/nmls-pe-final-service.mjs',"if(keys.some(k=>e[k]<PE_FINAL_ELIGIBILITY[k]&&!holds.includes(ELIGIBILITY_HOLDS[k])))fail('unavailable');","",'tests/pe-final-assessment.test.mjs','eligibility matches'),
 ('Video withheld over five minutes','config/nmls/pe-course-video.mjs',"placed.durationSeconds > slot.maxSeconds","placed.durationSeconds > 3600",'tests/pe-course-video.test.mjs',None),
 ('Admin pipeline refuses PE video over five minutes','netlify/functions/_lib/video-console.mjs',"Number(asset.duration_seconds) <= PE_VIDEO_MAX_SECONDS","Number(asset.duration_seconds) <= 3600",'tests/pe-course-video.test.mjs',None),
 ('Retired peer/revision texts not sent',S,"const RETIRED_UNIT_FIELDS=['peer','revision','evidence'];","const RETIRED_UNIT_FIELDS=['evidence'];",'tests/pe-course-checks.test.mjs','retired'),
 ('Answer-key SQL in sync with config','database/drafts/pe-course-check-items.sql',"commit;\n","commit;\n-- hand edit\n",'tests/pe-course-checks.test.mjs','in sync'),
]
results=[]
for name,path,old,new,test,pattern in M:
  text=open(path).read()
  if text.count(old)!=1: results.append((name,'MUTATION_NOT_APPLIED')); print(name,'NOT APPLIED',text.count(old)); continue
  shutil.copy(path,path+'.bak'); open(path,'w').write(text.replace(old,new))
  cmd=['node','--test']+(['--test-name-pattern',pattern] if pattern else [])+[test]
  try: r=subprocess.run(cmd,capture_output=True,text=True)
  finally: shutil.move(path+'.bak',path)
  failed='# fail 0' not in r.stdout
  results.append((name,'FAILS as expected' if failed else 'STILL PASSES'))
  print(name,'->',results[-1][1],flush=True)
# protected bank copied into dist
shutil.copy('config/nmls/pe-final/bank-candidate.json','dist/bank-candidate.json')
r=subprocess.run(['node','--test','tests/pe-final-privacy.test.mjs'],capture_output=True,text=True);os.remove('dist/bank-candidate.json')
results.append(('Protected bank never under dist/','FAILS as expected' if '# fail 0' not in r.stdout else 'STILL PASSES'));print(results[-1])
if len(sys.argv)>1: json.dump(results,open(sys.argv[1],'w'),indent=1)
bad=[r for r in results if r[1]!='FAILS as expected']
print(f'{len(results)-len(bad)} of {len(results)} rules: a test fails when the rule is broken')
sys.exit(1 if bad else 0)
