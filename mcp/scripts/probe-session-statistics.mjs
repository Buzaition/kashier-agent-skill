// Local operator only. Fixed read routes, no records or arbitrary response values.
import {config,configurationStatus} from '../src/core.mjs';
import {getJson} from '../src/reads.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
const c=config(),s=configurationStatus(c);
const fields=new Set(['data','body','response','docs','items','records','sessions','paymentSessions','pagination','total','page','limit','pages','totalPages','count','statistics','summary','status','message','paid','unpaid','pending','expired','cancelled','totalAmount','paidAmount','currency','success','failed','totalCount','totalPaidAmount','totalPendingAmount']);
const type=v=>v===null?'null':Array.isArray(v)?'array':typeof v;
function shape(v,depth=0){
 if(Array.isArray(v))return {type:'array',length:v.length};
 if(!v||typeof v!=='object'||depth>=3)return {type:type(v)};
 const keys=Object.keys(v);
 return {type:'object',fields:Object.fromEntries(keys.filter(k=>fields.has(k)).map(k=>[k,shape(v[k],depth+1)])),unknownFieldCount:keys.filter(k=>!fields.has(k)).length};
}
if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled){console.error('Test credentials and merchant read opt-in required');process.exitCode=1;}
else{
 const results=[];
 for(const [operation,path] of [['listPaymentSessions','/v3/payment/sessions'],['getPaymentLinkStatistics','/v2/payment-link/statistics']]){
  try{const d=await getJson(path,c.secretKey,fetch);results.push({operation,ok:true,shape:shape(d)});}
  catch(e){results.push({operation,ok:false,...safeDiagnostic(e)});}
 }
 console.log(JSON.stringify({mode:'test',results,recordValuesOmitted:true},null,2));
 if(results.some(r=>!r.ok))process.exitCode=1;
}
