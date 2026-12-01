import {createPeLiveHandler} from './_lib/nmls-pe-live-http.mjs';
export const config={path:'/api/student/pe-live'};
export default createPeLiveHandler('student');
