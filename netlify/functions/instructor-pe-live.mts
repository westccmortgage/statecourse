import {createPeLiveHandler} from './_lib/nmls-pe-live-http.mjs';
export const config={path:'/api/admin/pe-live'};
export default createPeLiveHandler('instructor');
