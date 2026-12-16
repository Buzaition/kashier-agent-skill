// Local-only structural probe. No raw provider values, IDs or response bodies.
import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const type=v=>v===undefined?'missing':v===null?'null':Array.isArray(v)?'array':typeof v;
function describe(v,c,expected){
 const fields=['merchantId','merchantPayformanceId','transactionId','merchantOrderId','orderId','mode','merchant','order','transaction'];
 const out={type:type(v),fields:Object.fromEntries(fields.map(k=>[k,type(v?.[k])]))};
 for(const key of ['merchantId','merchantPayformanceId']){
  out[key+'Comparison']=typeof v?.[key]==='string'?(v[key]===c.merchantId?'MATCH':'MISMATCH'):'UNAVAILABLE';
 }
 out.transactionIdComparison=typeof v?.transactionId==='string'?(v.transactionId===expected?'MATCH':'MISMATCH'):'UNAVAILABLE';
 out.modeComparison=v?.mode===undefined?'UNAVAILABLE':v.mode==='test'?'MATCH':'MISMATCH';
 return out;
}
export async function probeWebhookParent(c,transactionId,fetcher=fetch){
 const s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(typeof transactionId!=='string'||transactionId.length<1||transactionId.length>128||!/^[A-Za-z0-9_-]+$/.test(transactionId)||/\s/.test(transactionId))throw Error('Invalid transaction ID');
 const raw=await getJson('/v2/aggregator/transactions/'+encodeURIComponent(transactionId),c.secretKey,fetcher);
 const candidates={root:raw,body:raw?.body,data:raw?.data,bodyMerchant:raw?.body?.merchant,bodyOrder:raw?.body?.order,bodyTransaction:raw?.body?.transaction,dataTransaction:raw?.data?.transaction};
 return {mode:'test',observations:Object.fromEntries(Object.entries(candidates).map(([k,v])=>[k,describe(v,c,transactionId)])),ownershipVerified:false,financialExecutionEnabled:false,warning:'Structural observations only; no alternative ownership contract accepted.'};
}
