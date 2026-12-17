import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {getMerchantResource} from './merchant-resources.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const scalar=v=>typeof v==='string'&&v.length<=160||typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean';
const pick=(v,keys)=>obj(v)?Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)&&scalar(v[k])).map(k=>[k,v[k]])):null;
const shape=v=>{throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});};
function rows(v,max=20){if(!Array.isArray(v))shape(v);if(v.length>max)throw new SafeDiagnostic('PAGE_LIMIT');return v;}
function identity(v,key,expected){if(!obj(v))shape(v);if(!id(v[key])||(expected!==undefined&&v[key]!==expected))throw new SafeDiagnostic('IDENTITY_MISMATCH');}
function merchant(c,v,key='merchantId'){if(!obj(v))shape(v);if(v[key]!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');}
const defs=Object.freeze({
 listBatches:{name:'kashier_list_sandbox_billing_batches',keys:['currency','page'],kind:'batchList'},
 getBatch:{name:'kashier_get_sandbox_billing_batch',keys:['id'],kind:'batch'},
 getBatchItem:{name:'kashier_get_sandbox_billing_batch_item',keys:['id','batchId'],kind:'batchItem'},
 listPosTerminals:{name:'kashier_list_sandbox_terminals',keys:['page'],kind:'terminalList'},
 getTerminal:{name:'kashier_get_sandbox_terminal',keys:['id'],kind:'terminal'},
 getPaymentLinkEvents:{name:'kashier_get_sandbox_payment_link_events',keys:['id','page'],kind:'linkEvents'},
 getProductTimeline:{name:'kashier_get_sandbox_product_timeline',keys:['id'],kind:'productTimeline'}
});
export const administrationTools=Object.freeze(Object.entries(defs).map(([operation,d])=>Object.freeze({operation,name:d.name,kind:d.kind})));
const batchFields=['_id','currency','status','itemsCount','createdAt','updatedAt'];
const itemFields=['_id','batchId','amount','currency','dueDate','status','createdAt','updatedAt'];
const terminalFields=['_id','terminalId','status','mode','createdAt'];
const paginationFields=['total','page','limit','pages','totalPages'];
function batch(c,v,expected){merchant(c,v);identity(v,'_id',expected);return pick(v,batchFields);}
function item(v,parent,expected){identity(v,'_id',expected);if(v.batchId!==parent)throw new SafeDiagnostic('IDENTITY_MISMATCH');return pick(v,itemFields);}
function terminal(c,v,expected){
 merchant(c,v,'merchantPayformanceId');identity(v,'_id');
 if(v.mode!=='test')throw new SafeDiagnostic('IDENTITY_MISMATCH');
 if(expected!==undefined&&![v._id,v.terminalId,v.serialNo].includes(expected))throw new SafeDiagnostic('IDENTITY_MISMATCH');
 return pick(v,terminalFields);
}
async function getBatchParent(c,key,fetcher){const raw=await getJson('/v2/batch/'+encodeURIComponent(key),c.secretKey,fetcher);batch(c,raw?.data,key);return raw.data;}
export async function readAdministration(c,operation,input={},fetcher=fetch){
 if(!Object.hasOwn(defs,operation))throw Error('Unsupported operation');
 const d=defs[operation],s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!obj(input)||Object.keys(input).some(k=>!d.keys.includes(k)))throw Error('Unexpected input');
 for(const key of ['id','batchId'])if(d.keys.includes(key)&&!id(input[key]))throw Error('Invalid identifier');
 const page=input.page??1;if(!Number.isSafeInteger(page)||page<1||page>1000)throw Error('Invalid page');
 const q=new URLSearchParams({page:String(page),limit:'20'});
 const base={mode:'test',financialExecutionEnabled:false,fulfillmentVerified:false};
 let raw;
 switch(d.kind){
 case 'batchList':
  if(!['EGP','USD','EUR','GBP'].includes(input.currency))throw Error('Currency required');
  q.set('currency',input.currency);
  raw=await getJson('/v2/batch?'+q,c.secretKey,fetcher);
  return {...base,items:rows(raw?.data).map(v=>{if(v?.currency!==input.currency)throw new SafeDiagnostic('IDENTITY_MISMATCH');return batch(c,v);}),pagination:pick(raw,paginationFields)};
 case 'batch':{
  const parent=await getBatchParent(c,input.id,fetcher);
  // The provider returns an unpaginated detail; expose summary only.
  return {...base,item:batch(c,parent,input.id)};
 }
 case 'batchItem':
  await getBatchParent(c,input.batchId,fetcher);
  raw=await getJson('/v2/batch-item/'+encodeURIComponent(input.id),c.secretKey,fetcher);
  if(raw?.merchantId!==undefined)merchant(c,raw);
  return {...base,item:item(raw,input.batchId,input.id)};
 case 'terminalList':
  q.set('mode','test');q.set('merchantPayformanceId',c.merchantId);
  raw=await getJson('/v2/terminals?'+q,c.secretKey,fetcher);
  // Observed sandbox envelope is data[]; documented envelope is terminals[].
  if(!obj(raw)||(Object.hasOwn(raw,'terminals')&&Object.hasOwn(raw,'data')))shape(raw);
  const terminalRows=Object.hasOwn(raw,'terminals')?raw.terminals:raw.data;
  if(!Array.isArray(terminalRows))shape(raw);
  return {...base,items:rows(terminalRows).map(v=>terminal(c,v)),pagination:pick(raw.pagination,paginationFields)};
 case 'terminal':
  raw=await getJson('/v2/terminals/'+encodeURIComponent(input.id),c.secretKey,fetcher);
  return {...base,item:terminal(c,raw,input.id)};
 case 'linkEvents':
  await getMerchantResource(c,'payment_links',input.id,fetcher);
  raw=await getJson('/v2/payment-link/'+encodeURIComponent(input.id)+'/events?'+q,c.secretKey,fetcher);
  return {...base,items:rows(raw?.records).map(v=>{
    if(!obj(v)||typeof v.event!=='string'||!scalar(v.event))shape(v);
    return {...pick(v,['event']),...pick(v.metadata,['timestamp'])};
  })};
 case 'productTimeline':
  await getMerchantResource(c,'products',input.id,fetcher);
  raw=await getJson('/v2/products/'+encodeURIComponent(input.id)+'/timeline',c.secretKey,fetcher);
  if(raw?.data?.productId!==input.id)throw new SafeDiagnostic('IDENTITY_MISMATCH');
  return {...base,items:rows(raw.data.timeline,100).map(v=>{identity(v,'_id');return pick(v,['_id','action','timestamp']);})};
 }
}
