export const config = { path: '/api/student/nmls/demo' };

// Retired vendor demonstration. No operation can launch a check or advance a course.
export default function demo() {
  return Response.json({error:'demonstration_retired', href:'/student/nmls-course/'},
    {status:410, headers:{'cache-control':'no-store'}});
}
