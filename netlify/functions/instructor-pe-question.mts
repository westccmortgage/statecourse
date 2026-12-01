import {createPeQuestionHandler} from './_lib/nmls-pe-question-http.mjs';
export const config={path:'/api/admin/pe-question'};
export default createPeQuestionHandler('instructor');
