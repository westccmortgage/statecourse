import {createPeQuestionHandler} from './_lib/nmls-pe-question-http.mjs';
export const config={path:'/api/student/pe-question'};
export default createPeQuestionHandler('student');
