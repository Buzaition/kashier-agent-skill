// Read-only webhook management metadata. The provider list spans both modes.
// Never expose live records, URLs, headers, request payloads or response bodies.
import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&v.length>=1&&v.length<=128&&/^[A-Za-z0-9_-]+$/.test(v)&&!/\s/.test(v);
const events=new Set(['pay','capture','authorize','refund','void','reversal','INITIATED','IN_TRANSIT','TRANSFERRED','FAILED','session_expired','session_abandoned']);
const event=v=>events.has(v)?v:'OTHER';
const deliveryStates=new Set(['delivered','failed','pending']);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const http=v=>Number.isInteger(v)&&v>=100&&v<=599;
const shape=v=>{throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});};
const mismatch=()=>{throw new SafeDiagnostic('IDENTITY_MISMATCH');};
function rows(v,max=100){if(!Array.isArray(v))shape(v);if(v.length>max)throw new SafeDiagnostic('PAGE_LIMIT');return v;}
function merchant(c,v,required=true){
 if(!obj(v))shape(v);
 if((required||Object.hasOwn(v,'merchantId'))&&v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
}
function mode(v){if(!['test','live'].includes(v.mode))shape(v);return v.mode;}
const base={mode:'test',financialExecutionEnabled:false,webhookMutationEnabled:false,deliverySignatureVerified:false,replayProtectionVerified:false,fulfillmentVerified:false};
const defs={
 listWebhooks:{name:'kashier_list_sandbox_webhooks',kind:'list'},
 getWebhookRecordsForTransaction:{name:'kashier_list_sandbox_transaction_webhook_records',kind:'transaction'},
 getWebhookRecordsForTransfer:{name:'kashier_list_sandbox_transfer_webhook_records',kind:'transfer'}
};
export const webhookReadTools=Object.freeze(Object.entries(defs).map(([operation,d])=>Object.freeze({operation,name:d.name,kind:d.kind})));
async function verifyParent(c,kind,resourceId,fetcher){
 const transfer=kind==='transfer',path=(transfer?'/v2/transfers/':'/v2/aggregator/transactions/')+encodeURIComponent(resourceId);
 const raw=await getJson(path,c.secretKey,fetcher);
 const v=transfer?raw:raw?.body;
 merchant(c,v);
 if(v[transfer?'transferId':'transactionId']!==resourceId)mismatch();
 if(Object.hasOwn(v,'mode')&&v.mode!=='test')mismatch();
}
export async function readWebhookMetadata(c,operation,input={},fetcher=fetch){
 if(!Object.hasOwn(defs,operation))throw Error('Unsupported operation');
 const kind=defs[operation].kind,s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled||(kind==='transfer'&&!s.sandboxFinancialReadsEnabled))throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!obj(input)||Object.keys(input).some(k=>kind==='list'||k!=='resourceId'))throw Error('Unexpected input');
 if(kind==='list'){
  const raw=await getJson('/v2/webhooks',c.secretKey,fetcher);
  const items=[],seen=new Set();
  // Observed sandbox envelope; reject ambiguous or explicitly unsuccessful responses.
  const list=Array.isArray(raw)?raw:obj(raw)&&Array.isArray(raw.body)&&!Object.hasOwn(raw,'data')&&(!Object.hasOwn(raw,'success')||raw.success===true)?raw.body:null;
  if(list===null)shape(raw);
  for(const v of rows(list)){
   merchant(c,v);
   if(mode(v)==='live')continue;
   if(!id(v._id)||seen.has(v._id))mismatch();
   seen.add(v._id);
   if(typeof v.isActive!=='boolean'||!Array.isArray(v.events)||v.events.length>50||v.events.some(e=>typeof e!=='string'||e.length>64))shape(v);
   items.push({webhookId:v._id,isActive:v.isActive,events:[...new Set(v.events.map(event))]});
  }
  return {...base,items,liveRecordsExcluded:true};
 }
 if(!id(input.resourceId))throw Error('Invalid resource ID');
 await verifyParent(c,kind,input.resourceId,fetcher);
 const raw=await getJson('/v2/webhooks/records/'+kind+'/'+encodeURIComponent(input.resourceId),c.secretKey,fetcher);
 if(raw?.success!==true)shape(raw);
 const items=[];
 for(const v of rows(raw.body)){
  merchant(c,v,false);
  if(v.resourceType!==kind||v.resourceId!==input.resourceId)mismatch();
  if(mode(v)==='live')continue;
  if((v.webhookId!==null&&!id(v.webhookId))||typeof v.eventType!=='string'||v.eventType.length>64||typeof v.status!=='string'||v.status.length>64||!count(v.attempts))shape(v);
  const responses=rows(v.responses??[],100).map(r=>{if(!obj(r)||!http(r.status))shape(r);return {httpStatus:r.status};});
  items.push({webhookId:v.webhookId,eventType:event(v.eventType),status:deliveryStates.has(v.status)?v.status:'OTHER',attempts:v.attempts,responses});
 }
 return {...base,resourceType:kind,resourceId:input.resourceId,parentOwnershipVerified:true,items,liveRecordsExcluded:true};
}
