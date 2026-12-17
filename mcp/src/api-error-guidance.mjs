// Offline guidance from sanitized error metadata. Never requests credentials or retries.
export const errorIndicators=['expired','notFound','invalidSession','invalidStatus','alreadyPaid','merchant','permission','validation','ipRestriction','environmentMismatch','paymentKey','secretKey','callbackDomain','networkFilter','rateLimit'];
export const diagnosticCodes=['HTTP_ERROR','NETWORK_ERROR','TIMEOUT','INVALID_JSON','BODY_TOO_LARGE','MISSING_BODY','CONFIG_REQUIRED','RESPONSE_SHAPE','PAGE_LIMIT','MERCHANT_MISMATCH','IDENTITY_MISMATCH','FEE_CONTRACT_MISMATCH','UNKNOWN_ERROR'];
export function diagnoseApiError(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['code','httpStatus','indicators','operationKind'].includes(k)))throw Error('Invalid diagnostic input');
 const {code,httpStatus,indicators=[],operationKind='unknown'}=input;
 if(!diagnosticCodes.includes(code)||!['read','write','unknown'].includes(operationKind)||!Array.isArray(indicators)||indicators.length>15||indicators.some(x=>!errorIndicators.includes(x))||(httpStatus!==undefined&&(!Number.isInteger(httpStatus)||httpStatus<100||httpStatus>599))||(code==='HTTP_ERROR'&&!(httpStatus>=400&&httpStatus<=599)))throw Error('Invalid diagnostic metadata');
 const categories=new Set(),checks=new Set();
 const add=(category,check)=>{categories.add(category);checks.add(check);};
 if(code==='HTTP_ERROR'){
  if(httpStatus===400||httpStatus===422)add('REQUEST_VALIDATION','Compare exact endpoint, request schema and session state with provider documentation.');
  else if(httpStatus===401||httpStatus===403)add('ACCESS_DENIED','Verify locally configured test environment, key type, granted permission and documented IP allowlist. Do not share or rotate secrets solely on this result.');
  else if(httpStatus===404)add('ROUTE_OR_RECORD_UNAVAILABLE','Check documented test host, route and exact record identity; do not fall back to production.');
  else if(httpStatus===409)add('STATE_CONFLICT','Read current record state and reconcile existing attempts.');
  else if(httpStatus===429)add('RATE_LIMIT','Respect provider rate limits and Retry-After guidance.');
  else if(httpStatus>=500)add('PROVIDER_OR_GATEWAY_ERROR','Check provider status and reconcile any ambiguous mutation outcome.');
  else add('HTTP_REJECTION','Review provider contract and sanitized diagnostic metadata.');
 }
 if(['NETWORK_ERROR','TIMEOUT'].includes(code))add('CONNECTIVITY','Check network, DNS and provider reachability from the configured environment.');
 if(['INVALID_JSON','MISSING_BODY','BODY_TOO_LARGE','RESPONSE_SHAPE','FEE_CONTRACT_MISMATCH'].includes(code))add('RESPONSE_CONTRACT','Compare bounded response shape with the expected contract; do not infer missing fields.');
 if(code==='CONFIG_REQUIRED')add('LOCAL_CONFIGURATION','Check local test credential presence and required read opt-ins.');
 if(['MERCHANT_MISMATCH','IDENTITY_MISMATCH'].includes(code))add('IDENTITY_MISMATCH','Stop processing; verify exact configured merchant and record identifiers.');
 if(code==='PAGE_LIMIT')add('RESPONSE_LIMIT','Use documented bounded pagination; never treat a truncated list as complete.');
 const hints={expired:['SESSION_STATE','Inspect current session state using the documented read API.'],invalidSession:['SESSION_STATE','Inspect current session state using the documented read API.'],invalidStatus:['SESSION_STATE','Inspect current session state using the documented read API.'],alreadyPaid:['SESSION_STATE','Inspect current session state using the documented read API.'],notFound:['ROUTE_OR_RECORD_UNAVAILABLE','Verify exact record and route without switching environment.'],merchant:['MERCHANT_CONFIGURATION','Check merchant binding locally.'],permission:['ACCESS_DENIED','Check least-privilege permission locally.'],validation:['REQUEST_VALIDATION','Compare request schema and state.'],ipRestriction:['IP_ALLOWLIST','Confirm documented IP restriction with merchant administrator.'],environmentMismatch:['ENVIRONMENT','Confirm test keys and test host match.'],paymentKey:['KEY_TYPE','Confirm payment API key configuration locally.'],secretKey:['KEY_TYPE','Confirm secret key configuration locally.'],callbackDomain:['CALLBACK_CONFIGURATION','Check registered HTTPS callback and allowed domain.'],networkFilter:['CONNECTIVITY','Check network filtering and provider reachability.'],rateLimit:['RATE_LIMIT','Respect documented rate limits.']};
 for(const i of new Set(indicators))add(...hints[i]);
 if(!categories.size)add('UNCLASSIFIED','Collect sanitized status and contract metadata; consult provider support.');
 if(operationKind!=='read')checks.add('Do not repeat an ambiguous write; reconcile provider state and obtain operator authorization first.');
 return {code,httpStatus:httpStatus??null,operationKind,possibleCategories:[...categories],checks:[...checks],causeConfirmed:false,automaticRetryAllowed:false,financialExecutionEnabled:false,warning:'Guidance only; status and keyword indicators do not establish root cause.'};
}
