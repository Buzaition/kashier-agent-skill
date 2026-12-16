import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const currencies=['EGP','USD','EUR','GBP'];
const state=v=>typeof v==='string'&&/^[A-Z_]{1,48}$/.test(v);
export function minorUnits(v){
 if(typeof v!=='string'&&typeof v!=='number')return null;
 const m=/^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(v));
 if(!m||m[0]!==String(v))return null;
 return Number(m[1])*100+Number((m[2]??'').padEnd(2,'0'));
}
const decimal=n=>String(Math.floor(n/100))+'.'+String(n%100).padStart(2,'0');
function shape(v){throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});}
function mismatch(){throw new SafeDiagnostic('IDENTITY_MISMATCH');}
function guard(c,financial=false){
 const s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled||(financial&&!s.sandboxFinancialReadsEnabled))throw new SafeDiagnostic('CONFIG_REQUIRED');
}
function exact(input,keys){if(!obj(input)||Object.keys(input).some(k=>!keys.includes(k)))throw Error('Unexpected input');}
async function session(c,sessionId,fetcher){
 if(!id(sessionId))throw Error('Invalid session ID');
 const raw=await getJson('/v3/payment/sessions/'+encodeURIComponent(sessionId)+'/payment',c.secretKey,fetcher);
 const v=raw?.data;
 if(!obj(v))shape(raw);
 if(v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(v.sessionId!==sessionId||!id(v.merchantOrderId))mismatch();
 const amount=minorUnits(v.amount);
 if(!state(v.status)||!amount||!currencies.includes(v.currency))shape(v);
 return {sessionId,merchantOrderId:v.merchantOrderId,orderId:id(v.orderId)&&v.orderId!=='NA'?v.orderId:null,status:v.status,amount:decimal(amount),currency:v.currency};
}
const safety={mode:'test',fulfillmentVerified:false,financialExecutionEnabled:false,settlementVerified:false};
export async function inspectSession(c,input,fetcher=fetch){
 guard(c);exact(input,['sessionId']);
 return {...safety,item:await session(c,input.sessionId,fetcher)};
}
async function evidence(c,input,refund,fetcher){
 guard(c,true);exact(input,['sessionId','merchantOrderId','amount','currency',...(refund?['refundTransactionId','refundAmount']:[])]);
 const expected=minorUnits(input.amount);
 if(!id(input.sessionId)||!id(input.merchantOrderId)||typeof input.amount!=='string'||!expected||!currencies.includes(input.currency))throw Error('Invalid expected payment identity');
 const expectedRefund=refund?minorUnits(input.refundAmount):null;
 if(refund&&(!id(input.refundTransactionId)||typeof input.refundAmount!=='string'||!expectedRefund||expectedRefund>expected))throw Error('Invalid expected refund');
 const s=await session(c,input.sessionId,fetcher);
 if(s.merchantOrderId!==input.merchantOrderId||s.currency!==input.currency||minorUnits(s.amount)!==expected||!s.orderId)mismatch();
 const q=new URLSearchParams({search:input.merchantOrderId});
 const raw=await getJson('/v3/payment/orders?'+q,c.secretKey,fetcher);
 if(raw?.status!=='SUCCESS'||!Array.isArray(raw.data))shape(raw);
 if(raw.data.length>100)throw new SafeDiagnostic('PAGE_LIMIT');
 const matches=raw.data.filter(v=>obj(v)&&v.merchantOrderId===input.merchantOrderId);
 if(matches.length!==1)mismatch();
 const o=matches[0];
 if(o.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(o.orderId!==s.orderId||!obj(o.order)||o.order.currency!==s.currency||minorUnits(o.order.amount)!==expected)mismatch();
 if(!Array.isArray(o.transactions)||o.transactions.length>100)shape(o);
 const totalRefunded=minorUnits(o.totalRefundedAmount);
 if(totalRefunded===null||totalRefunded>expected)shape(o);
 // Observed sandbox 3DS challenge sequence: one verify SUCCESS, one
 // authenticate_payer PENDING, one ACS result SUCCESS. Authentication
 // activities are not captures. Accept this narrow pattern only; final
 // payment/refund evidence must still pass every financial check below.
 const authOps=new Set(['3dsecure_verify','authenticate_payer','3dsecure_process_acs_result']);
 const authRows=o.transactions.filter(t=>obj(t)&&authOps.has(t.operation));
 const countAuth=(operation,status)=>authRows.filter(t=>t.operation===operation&&t.status===status).length;
 const observedAuthPattern=authRows.length===3&&
  countAuth('3dsecure_verify','SUCCESS')===1&&
  countAuth('authenticate_payer','PENDING')===1&&
  countAuth('3dsecure_process_acs_result','SUCCESS')===1;
 const captures=[],refunds=[],seen=new Set();
 let otherActivity=false,pendingActivity=false;
 const blockingActivities=[];
 // Expose only fixed known operation/status labels, never arbitrary provider strings.
 const knownOperations=new Set(['pay','refund','partial_refund','authorize','capture','void','reversal','3dsecure_verify','3dsecure','authenticate','authentication','authenticate_payer','3dsecure_process_acs_result']);
 const knownStatuses=new Set(['SUCCESS','FAILURE','PENDING','CREATED','INITIATED','AUTHORIZED','CAPTURED','EXPIRED','CANCELLED','VOIDED','REJECTED','FAILED']);
 const describe=(t,reason)=>({operation:knownOperations.has(t.operation)?t.operation:'OTHER',status:knownStatuses.has(t.status)?t.status:'OTHER',reason});
 for(const t of o.transactions){
  if(!obj(t))shape(t);
  if(t.operation==='3dsecure_verify')continue;
  if(!id(t.transactionId)||seen.has(t.transactionId)||!state(t.status))mismatch();
  seen.add(t.transactionId);
  if(observedAuthPattern&&(t.operation==='authenticate_payer'||t.operation==='3dsecure_process_acs_result'))continue;
  if(t.status==='FAILURE')continue;
  if(t.status!=='SUCCESS'){pendingActivity=true;blockingActivities.push(describe(t,'UNRESOLVED_STATUS'));continue;}
  if(!['pay','refund','partial_refund'].includes(t.operation)){otherActivity=true;blockingActivities.push(describe(t,'UNSUPPORTED_SUCCESS_OPERATION'));continue;}
  const amount=minorUnits(t.amount);
  if(t.currency!==s.currency||!amount)shape(t);
  (t.operation==='pay'?captures:refunds).push({transactionId:t.transactionId,amount});
 }
 const refunded=refunds.reduce((sum,r)=>sum+r.amount,0);
 const capture=captures.length===1&&captures[0].amount===expected?captures[0]:null;
 const consistent=!!capture&&!otherActivity&&!pendingActivity&&refunded===totalRefunded;
 const reviewReasons=[];
 if(!capture)reviewReasons.push('CAPTURE_COUNT_OR_AMOUNT_MISMATCH');
 if(otherActivity)reviewReasons.push('OTHER_SUCCESS_ACTIVITY');
 if(pendingActivity)reviewReasons.push('UNRESOLVED_ACTIVITY');
 if(refunded!==totalRefunded)reviewReasons.push('REFUND_TOTAL_MISMATCH');
 const base={...safety,authenticationPattern:observedAuthPattern?'OBSERVED_3DS_CHALLENGE_COMPLETED':'NOT_MATCHED',reviewReasons,blockingActivities,activityCounts:{transactions:o.transactions.length,successfulPayments:captures.length,successfulRefunds:refunds.length},sessionId:s.sessionId,merchantOrderId:s.merchantOrderId,orderId:s.orderId,sessionStatus:s.status,
  orderStatus:state(o.status)?o.status:null,currency:s.currency,expectedAmount:decimal(expected),providerReportedRefunded:decimal(totalRefunded),
  captureTransactionId:capture?.transactionId??null,requiresReview:!consistent};
 if(!refund){
  const verified=consistent&&s.status==='PAID'&&o.status==='CAPTURED'&&totalRefunded===0;
  if(s.status!=='PAID')reviewReasons.push('SESSION_NOT_PAID');
  if(o.status!=='CAPTURED')reviewReasons.push('ORDER_NOT_CAPTURED');
  if(totalRefunded!==0)reviewReasons.push('REFUNDS_PRESENT');
  return {...base,providerCaptureVerified:verified,requiresReview:!verified};
 }
 const match=refunds.find(t=>t.transactionId===input.refundTransactionId);
 // Observed test order retains CAPTURED after two successful refunds that
 // exhaust its original capture. Permit this narrow status combination
 // only when the full transaction evidence is independently consistent.
 const observedFullRefund=consistent&&totalRefunded===expected&&
  s.status==='REFUNDED'&&o.status==='CAPTURED'&&refunds.length>=2;
 const refundStatusMatches=totalRefunded===expected?
  s.status==='REFUNDED'&&(o.status==='REFUNDED'||observedFullRefund):
  totalRefunded>0&&s.status==='PARTIALLY_REFUNDED'&&o.status==='PARTIALLY_REFUNDED';
 const verified=consistent&&refundStatusMatches&&match?.amount===expectedRefund;
 if(!refundStatusMatches)reviewReasons.push('REFUND_STATUS_MISMATCH');
 if(match?.amount!==expectedRefund)reviewReasons.push('REFUND_TRANSACTION_OR_AMOUNT_MISMATCH');
 return {...base,refundStatusPattern:observedFullRefund?'OBSERVED_FULL_REFUND_ORDER_CAPTURED':'STANDARD_OR_UNCONFIRMED',refundTransactionId:input.refundTransactionId,expectedRefundAmount:decimal(expectedRefund),providerRefundVerified:verified,requiresReview:!verified};
}
export const verifyPayment=(c,input,fetcher=fetch)=>evidence(c,input,false,fetcher);
export const verifyRefund=(c,input,fetcher=fetch)=>evidence(c,input,true,fetcher);
