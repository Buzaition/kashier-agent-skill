import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12;
const money=v=>num(v)||typeof v==='string'&&/^[0-9]{1,12}(?:\.[0-9]{1,6})?$/.test(v);
function guard(c){const s=configurationStatus(c);if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');}
function shape(v){throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});}
export async function listPaymentSessions(c,fetcher=fetch){
 guard(c);
 const d=await getJson('/v3/payment/sessions',c.secretKey,fetcher);
 if(!Array.isArray(d?.data))shape(d);
 if(d.data.length>20)throw new SafeDiagnostic('PAGE_LIMIT');
 const items=d.data.map(v=>{
  if(!obj(v))shape(v);
  if(v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
  const sessionId=v._id??v.sessionId;
  if(typeof sessionId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)||(v._id!==undefined&&v.sessionId!==undefined&&v._id!==v.sessionId))throw new SafeDiagnostic('IDENTITY_MISMATCH');
  if(typeof v.status!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(v.status))shape(v);
  const out={sessionId,status:v.status};
  for(const k of ['createdAt','updatedAt','expireAt'])if(typeof v[k]==='string'&&v[k].length<=48&&/^\d{4}-\d{2}-\d{2}[T ]/.test(v[k])&&Number.isFinite(Date.parse(v[k])))out[k]=v[k];
  for(const k of ['capturedAmount','refundedAmount'])if(money(v[k]))out[k]=v[k];
  if(obj(v.paymentParams)){
   if(money(v.paymentParams.amount))out.amount=v.paymentParams.amount;
   if(['EGP','USD','EUR','GBP'].includes(v.paymentParams.currency))out.currency=v.paymentParams.currency;
  }
  return out;
 });
 const pagination=obj(d.pagination)?Object.fromEntries(['total','limit','page','pages'].filter(k=>Number.isSafeInteger(d.pagination[k])&&d.pagination[k]>=0).map(k=>[k,d.pagination[k]])):null;
 return {mode:'test',items,pagination,providerPageOnly:true,fulfillmentVerified:false,financialExecutionEnabled:false};
}
export async function readPaymentLinkStatistics(c,fetcher=fetch){
 guard(c);
 const d=await getJson('/v2/payment-link/statistics',c.secretKey,fetcher);
 if(!obj(d?.statistics)||!num(d.statistics.totalPaidAmount))shape(d);
 const statistics={totalPaidAmount:d.statistics.totalPaidAmount};
 // These five additional counters were observed on the test API. Missing is not zero.
 for(const key of ['totalPaymentLinks','paidCount','unpaidCount','expiredCount','cancelledCount']){
  if(!Object.hasOwn(d.statistics,key))continue;
  if(!Number.isSafeInteger(d.statistics[key])||d.statistics[key]<0)shape(d);
  statistics[key]=d.statistics[key];
 }
 return {mode:'test',statistics,omittedFieldCount:Object.keys(d.statistics).filter(k=>!Object.hasOwn(statistics,k)).length,partial:true,currencyVerified:false,merchantIdentityVerified:false,financialExecutionEnabled:false};
}
