// Local read-only acceptance matrix. Never emits session/order IDs or raw response bodies.
import {config,configurationStatus} from '../src/core.mjs';
import {listPaymentSessions} from '../src/session-statistics.mjs';
import {inspectSession} from '../src/payment-verification.mjs';
import {inspectLifecycle} from '../src/session-lifecycle.mjs';
import {safeDiagnostic,safeFetch} from '../src/diagnostics.mjs';
const statuses=new Set(['CREATED','OPENED','PENDING','ABANDONED','PAID','FAILED','EXPIRED','AUTHORIZED','REFUNDED','PARTIALLY_REFUNDED','REFUND_PENDING','VOIDED','REVERSED','REJECTED']);
const state=v=>statuses.has(v)?v:'OTHER';
const indicators={
 expired:/\bexpired\b/i,notFound:/\bnot found\b/i,invalidSession:/\binvalid session\b/i,
 invalidStatus:/\binvalid (?:session )?(?:status|state)\b/i,
 alreadyPaid:/\balready (?:paid|captured)\b/i,merchant:/\bmerchant\b/i,
 permission:/\b(?:permission|forbidden|unauthorized|not authorized)\b/i,
 validation:/\b(?:validation|invalid|bad request)\b/i
};
async function inspectError(response){
 const reader=response.body?.getReader();
 if(!reader)return [];
 const decoder=new TextDecoder();let sample='',size=0;
 try{
  while(size<4096){const {done,value}=await reader.read();if(done)break;const part=value.subarray(0,4096-size);size+=part.byteLength;sample+=decoder.decode(part,{stream:true});}
  sample+=decoder.decode();
 }catch{return [];}finally{try{await reader.cancel();}catch{}reader.releaseLock();}
 return Object.entries(indicators).filter(([,pattern])=>pattern.test(sample)).map(([name])=>name);
}
export async function runLifecycleAcceptance(c,fetcher=fetch){
 const s=configurationStatus(c);
 if(c.mode!=='test'||!s.testSecretConfigured||!s.merchantConfigured||!s.sandboxMerchantReadsEnabled)throw Error('Test configuration required');
 const list=await listPaymentSessions(c,fetcher);
 const results=[];
 for(const [index,row] of list.items.slice(0,5).entries()){
  const entry={sample:index+1,listStatus:state(row.status),sessionInspection:'not_checked',lifecycle:'not_checked'};
  let flags=[];
  try{
   const {item}=await inspectSession(c,{sessionId:row.sessionId},fetcher);
   entry.sessionInspection='matched';entry.sessionStatus=state(item.status);
   const observedFetch=async(url,opts)=>{
    const res=await safeFetch(fetcher,url,opts);
    if(!res.ok){flags=await inspectError(res);return new Response(null,{status:res.status});}
    return res;
   };
   const lifecycle=await inspectLifecycle(c,{sessionId:item.sessionId,merchantOrderId:item.merchantOrderId,amount:item.amount,currency:item.currency},observedFetch);
   entry.lifecycle='matched';entry.lifecycleStatus=state(lifecycle.status);
   entry.statusMatches=entry.lifecycleStatus===entry.sessionStatus;
  }catch(error){entry[entry.sessionInspection==='matched'?'lifecycle':'sessionInspection']='failed';entry.diagnostic=safeDiagnostic(error);if(flags.length)entry.errorTextIndicators=flags;}
  results.push(entry);
 }
 return {mode:'test',sampleLimit:5,providerPageOnly:true,results,financialExecutionEnabled:false,warning:'Indicators are keyword matches only, not confirmed error causes. No writes or retries.'};
}
