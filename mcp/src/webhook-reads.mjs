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
// Attach only a fixed request-stage label; preserve the original safe error code.
async function readAtStage(c,path,stage,fetcher){
 try{return await getJson(path,c.secretKey,fetcher);}
 catch(error){
  if(error instanceof SafeDiagnostic)throw new SafeDiagnostic(error.code,{status:error.status,shape:error.shape,stage});
  throw new SafeDiagnostic('UNKNOWN_ERROR',{stage});
 }
}
async function verifyParent(c,kind,resourceId,fetcher){
 const transfer=kind==='transfer',path=(transfer?'/v2/transfers/':'/v2/aggregator/transactions/')+encodeURIComponent(resourceId);
 const raw=await readAtStage(c,path,transfer?'TRANSFER_DETAIL_READ':'TRANSACTION_DETAIL_READ',fetcher);
 const v=transfer?raw:raw?.body;
 merchant(c,v,transfer);
 if(v[transfer?'transferId':'transactionId']!==resourceId)mismatch();
 if(Object.hasOwn(v,'mode')&&v.mode!=='test')mismatch();
 if(transfer||Object.hasOwn(v,'merchantId'))return 'DIRECT_MERCHANT_MATCH';
 // Sandbox transaction detail can omit merchantId. Independently bind its
 // exact order reference, provider order ID and unique transaction to an
 // explicitly owned order. Never fall back after an explicit mismatch.
 if(!configurationStatus(c).sandboxFinancialReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!id(v.merchantOrderId)||!obj(v.order)||!id(v.order.orderId))mismatch();
 if(Object.hasOwn(v,'merchantPayformanceId')&&v.merchantPayformanceId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 merchant(c,v.order,false);
 if(Object.hasOwn(v.order,'mode')&&v.order.mode!=='test')mismatch();
 const q=new URLSearchParams({search:v.merchantOrderId});
 const orderResponse=await readAtStage(c,'/v3/payment/orders?'+q,'ORDER_OWNERSHIP_READ',fetcher);
 if(orderResponse?.status!=='SUCCESS')shape(orderResponse);
 const candidates=rows(orderResponse.data).filter(o=>obj(o)&&o.merchantOrderId===v.merchantOrderId);
 if(candidates.length!==1)mismatch();
 const order=candidates[0];
 merchant(c,order);
 if(order.orderId!==v.order.orderId||(Object.hasOwn(order,'mode')&&order.mode!=='test'))mismatch();
 const transactions=rows(order.transactions);
 if(transactions.some(t=>!obj(t)||!id(t.transactionId)))shape(order);
 const matches=transactions.filter(t=>t.transactionId===resourceId);
 if(matches.length!==1)mismatch();
 merchant(c,matches[0],false);
 if(Object.hasOwn(matches[0],'mode')&&matches[0].mode!=='test')mismatch();
 return 'ORDER_TRANSACTION_MATCH';
}
export async function readWebhookMetadata(c,operation,input={},fetcher=fetch){
 if(!Object.hasOwn(defs,operation))throw Error('Unsupported operation');
 const kind=defs[operation].kind,s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled||(kind==='transfer'&&!s.sandboxFinancialReadsEnabled))throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!obj(input)||Object.keys(input).some(k=>kind==='list'||k!=='resourceId'))throw Error('Unexpected input');
 if(kind==='list'){
  const raw=await readAtStage(c,'/v2/webhooks','WEBHOOK_CONFIGURATION_READ',fetcher);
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
 const parentOwnershipSource=await verifyParent(c,kind,input.resourceId,fetcher);
 const raw=await readAtStage(c,'/v2/webhooks/records/'+kind+'/'+encodeURIComponent(input.resourceId),'WEBHOOK_DELIVERY_RECORDS_READ',fetcher);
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
 return {...base,resourceType:kind,resourceId:input.resourceId,parentOwnershipVerified:true,parentOwnershipSource,items,liveRecordsExcluded:true};
}
