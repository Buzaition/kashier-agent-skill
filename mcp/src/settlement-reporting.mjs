// Settlement reporting only: never initiates settlement or proves bank receipt.
import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&v.length>=1&&v.length<=128&&/^[A-Za-z0-9_-]+$/.test(v)&&!/\s/.test(v);
const number=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12;
const count=v=>Number.isSafeInteger(v)&&v>=0;
const currencies=['EGP','USD','EUR','GBP'];
const states=['open','in_progress','closed','failed'];
const date=v=>typeof v==='string'&&v.length<=48&&/^\d{4}-\d{2}-\d{2}(?:[T ]|$)/.test(v)&&Number.isFinite(Date.parse(v));
const token=v=>typeof v==='string'&&v.length<=48&&/^[A-Za-z0-9_-]+$/.test(v)&&!/\s/.test(v);
const shape=v=>{throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});};
const mismatch=()=>{throw new SafeDiagnostic('IDENTITY_MISMATCH');};
function merchant(c,v){if(!obj(v))shape(v);if(v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');}
function rows(v,max=20){if(!Array.isArray(v))shape(v);if(v.length>max)throw new SafeDiagnostic('PAGE_LIMIT');return v;}
function unique(items,key){if(new Set(items.map(v=>v[key])).size!==items.length)mismatch();return items;}
function fields(v,defs){const out={};for(const [k,check] of Object.entries(defs)){if(!Object.hasOwn(v,k))continue;if(!check(v[k]))shape(v);out[k]=v[k];}return out;}
const pagination=v=>obj(v)?fields(v,{total:count,limit:count,page:count,pages:count,totalPages:count}):null;
const monetary={totalOriginalAmount:number,totalSettlementAmount:number};
const windowFields={accountId:id,windowDate:date,startDate:date,endDate:date,...monetary,transactionsCount:count,batchesCount:count,currency:v=>currencies.includes(v)};
const batchFields={rfsDate:date,channel:token,method:token,transactionsCount:count,...monetary,totalFees:number,totalVat:number,currency:v=>currencies.includes(v)};
function windowRow(c,v,expected){
 merchant(c,v);if(!id(v.windowId)||(expected!==undefined&&v.windowId!==expected))mismatch();
 if(!states.includes(v.status))shape(v);
 return {windowId:v.windowId,status:v.status,...fields(v,windowFields)};
}
function batchRow(c,v,windowId,expected){
 if(!obj(v))shape(v);
 if(Object.hasOwn(v,'merchantId')&&v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(!id(v.batchId)||(expected!==undefined&&v.batchId!==expected)||(Object.hasOwn(v,'windowId')&&v.windowId!==windowId))mismatch();
 return {batchId:v.batchId,...fields(v,batchFields)};
}
const root='/v3/payment/settlement/windows';
const base={mode:'test',financialExecutionEnabled:false,settlementAuthorized:false,bankReceiptVerified:false,currencyInferred:false};
async function readWindow(c,idValue,fetcher){
 const raw=await getJson(root+'/'+encodeURIComponent(idValue),c.secretKey,fetcher);
 const v=raw?.data,item=windowRow(c,v,idValue);
 const batches=unique(rows(v.batches,100).map(b=>batchRow(c,b,idValue)),'batchId');
 return {...item,batches};
}
const defs={
 listSettlementWindows:{name:'kashier_list_sandbox_settlement_windows',kind:'windows',keys:['page','status']},
 getSettlementWindow:{name:'kashier_get_sandbox_settlement_window',kind:'window',keys:['windowId']},
 getSettlementWindowBatch:{name:'kashier_get_sandbox_settlement_window_batch',kind:'batch',keys:['windowId','batchId']},
 listSettledTransactions:{name:'kashier_list_sandbox_settled_transactions',kind:'transactions',keys:['page']}
};
export const settlementTools=Object.freeze(Object.entries(defs).map(([operation,d])=>Object.freeze({operation,name:d.name,kind:d.kind})));
export async function readSettlementReporting(c,operation,input={},fetcher=fetch){
 if(!Object.hasOwn(defs,operation))throw Error('Unsupported operation');
 const d=defs[operation],s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxFinancialReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!obj(input)||Object.keys(input).some(k=>!d.keys.includes(k)))throw Error('Unexpected input');
 for(const key of ['windowId','batchId'])if(d.keys.includes(key)&&!id(input[key]))throw Error('Invalid ID');
 const page=input.page??1;
 if(!Number.isSafeInteger(page)||page<1||page>1000)throw Error('Invalid page');
 const status=input.status??'all';
 if(!['all',...states].includes(status))throw Error('Invalid status');
 const q=new URLSearchParams({page:String(page),limit:'20'});
 if(d.kind==='windows'){
  q.set('status',status);
  const raw=await getJson(root+'?'+q,c.secretKey,fetcher);
  const items=unique(rows(raw?.data).map(v=>windowRow(c,v)),'windowId');
  if(status!=='all'&&items.some(v=>v.status!==status))mismatch();
  return {...base,items,pagination:pagination(raw?.pagination),providerPageOnly:true};
 }
 if(d.kind==='window')return {...base,item:await readWindow(c,input.windowId,fetcher)};
 if(d.kind==='batch'){
  const parent=await readWindow(c,input.windowId,fetcher);
  const bound=parent.batches.find(b=>b.batchId===input.batchId);
  if(!bound)mismatch();
  const raw=await getJson(root+'/'+encodeURIComponent(input.windowId)+'/batches/'+encodeURIComponent(input.batchId),c.secretKey,fetcher);
  const item=batchRow(c,raw?.data,input.windowId,input.batchId);
  // Reject conflicting overlapping evidence; never infer merchant from a standalone batch.
  for(const key of Object.keys(bound))if(Object.hasOwn(item,key)&&item[key]!==bound[key])mismatch();
  return {...base,windowId:input.windowId,parentStatus:parent.status,parentOwnershipVerified:true,item};
 }
 const raw=await getJson('/v2/aggregator/settlement-transactions?'+q,c.secretKey,fetcher);
 const items=unique(rows(raw?.body).map(v=>{
  merchant(c,v);if(!id(v.transactionId))mismatch();
  return {transactionId:v.transactionId,...fields(v,{merchantOrderId:id,settlementWindowId:id,settlementBatchId:id,amount:number,settlementAmount:number,currency:v=>currencies.includes(v),status:token,method:token,channel:token,rfsDate:date})};
 }),'transactionId');
 return {...base,items,pagination:pagination(raw?.pagination),providerPageOnly:true,summaryOmitted:true};
}
