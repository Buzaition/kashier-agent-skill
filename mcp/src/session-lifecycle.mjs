// Additional reference-integration routes, not part of the pinned OpenAPI inventory.
// GET is a test-only preview; PATCH is never executed by this module.
import {configurationStatus,origin} from './core.mjs';
import {getJson} from './reads.mjs';
import {minorUnits} from './payment-verification.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const states=new Set(['CREATED','OPENED','PENDING','ABANDONED','PAID','FAILED','EXPIRED','AUTHORIZED','REFUNDED','PARTIALLY_REFUNDED','REFUND_PENDING','VOIDED','REVERSED','REJECTED']);
const terminal=new Set(['EXPIRED','ABANDONED','FAILED','REJECTED']);
const decimal=n=>String(Math.floor(n/100))+'.'+String(n%100).padStart(2,'0');
function shape(v){throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});}
function validate(c,input,preview){
 const s=configurationStatus(c);
 if(c.mode!=='test'||!s.testSecretConfigured||!s.merchantConfigured||!s.sandboxMerchantReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!obj(input)||Object.keys(input).some(k=>!['sessionId','merchantOrderId','amount','currency'].includes(k)))throw Error('Unexpected input');
 if(!id(input.sessionId)||!id(input.merchantOrderId)||typeof input.amount!=='string'||!minorUnits(input.amount)||!['EGP','USD','EUR','GBP'].includes(input.currency))throw Error('Invalid session identity');
 if(preview&&!/^mcp-test-[A-Za-z0-9_-]{1,80}$/.test(input.merchantOrderId))throw Error('Synthetic order required for abandon preview');
}
async function read(c,input,fetcher){
 const path='/v3/payment/sessions/'+encodeURIComponent(input.sessionId);
 const raw=await getJson(path,c.secretKey,fetcher);
 if(!obj(raw))shape(raw);
 const v=Object.hasOwn(raw,'data')?raw.data:raw;
 if(!obj(v))shape(raw);
 if(Object.hasOwn(raw,'data')&&Object.hasOwn(raw,'_id'))shape(raw);
 if(v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(v._id!==input.sessionId||!obj(v.paymentParams)||v.paymentParams.order!==input.merchantOrderId||v.paymentParams.currency!==input.currency||minorUnits(v.paymentParams.amount)!==minorUnits(input.amount))throw new SafeDiagnostic('IDENTITY_MISMATCH');
 const captured=minorUnits(v.capturedAmount),refunded=minorUnits(v.refundedAmount);
 if(!states.has(v.status)||captured===null||refunded===null||refunded>captured)shape(v);
 const zero=captured===0&&refunded===0;
 return {mode:'test',sessionId:input.sessionId,merchantOrderId:input.merchantOrderId,amount:decimal(minorUnits(input.amount)),currency:input.currency,status:v.status,capturedAmount:decimal(captured),refundedAmount:decimal(refunded),terminalZeroCaptureObserved:zero&&terminal.has(v.status),openZeroCaptureObserved:zero&&['CREATED','OPENED'].includes(v.status),providerContract:'REFERENCE_ROUTE_UNCONFIRMED',fulfillmentVerified:false,financialExecutionEnabled:false,settlementVerified:false};
}
export async function inspectLifecycle(c,input,fetcher=fetch){
 validate(c,input,false);return read(c,input,fetcher);
}
export async function prepareAbandon(c,input,fetcher=fetch){
 validate(c,input,true);
 const evidence=await read(c,input,fetcher);
 return {mode:'test',kind:'non_executable_abandon_preview',evidence,executionEnabled:false,
  requestPreview:evidence.openZeroCaptureObserved?{method:'PATCH',origin,path:'/v3/payment/sessions/'+encodeURIComponent(input.sessionId),authentication:'raw test secret in Authorization',body:null}:null,
  prerequisites:['Confirm provider route and permissions independently','Recheck exact merchant, order, amount and zero capture immediately before mutation','Operator approval outside model-controlled inputs','After any mutation, independently read terminal zero-capture evidence before business state changes'],
  warning:'No PATCH sent. This snapshot does not authorize abandonment, retry, cash conversion or fulfillment.'};
}
export const additionalSessionContracts=()=>({source:'reference integration; separate from pinned OpenAPI',routes:[
 {method:'GET',path:'/v3/payment/sessions/{sessionId}',status:'sandbox_read_preview',acceptance:'partial_authenticated_record_observed',observations:{refundedSession:'matched_record',paidSession:'HTTP_400_CAUSE_UNKNOWN',sampleSize:4,refundedMatched:1,paidHttp400:3,documentedPaymentMatched:4},tool:'kashier_inspect_sandbox_session_lifecycle'},
 {method:'PATCH',path:'/v3/payment/sessions/{sessionId}',status:'non_executable_preview',tool:'kashier_prepare_sandbox_abandon_session'}
],providerVerified:false,executionEnabled:false});
