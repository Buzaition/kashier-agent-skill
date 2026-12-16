import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const scalar=v=>typeof v==='string'&&v.length<=200||typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean';
const select=(v,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)&&scalar(v[k])).map(k=>[k,v[k]]));
const shape=v=>{throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});};
function rows(v,max=20){if(!Array.isArray(v))shape(v);if(v.length>max)throw new SafeDiagnostic('PAGE_LIMIT');return v;}
function requireFields(v,fields){if(!obj(v)||!fields.every(k=>Object.hasOwn(v,k)&&scalar(v[k])))shape(v);return v;}
function amount(v){if(typeof v!=='string'||!/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(v)||Number(v)<=0)throw Error('Invalid amount');return v;}
function page(v=1){if(!Number.isSafeInteger(v)||v<1||v>1000)throw Error('Invalid page');return v;}
function guard(c,financial){
 const s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!(financial?s.sandboxFinancialReadsEnabled:s.sandboxMerchantReadsEnabled))throw new SafeDiagnostic('CONFIG_REQUIRED');
}
const schedulerFields=['schedulerId','merchantTransferId','amount','method','status','recurringFrequency','startDate','endDate','nextRun','createdAt'];
const batchFields=['batchId','merchantBatchId','method','totalCount','successCount','failureCount','status','createdAt'];
const transferFields=['transferId','merchantTransferId','amount','method','status','createdAt','updatedAt'];
const configMap=Object.freeze({
 getInstallmentBanks:{name:'kashier_list_sandbox_installment_banks',kind:'banks',path:'/merchant/installments/banks/plans',keys:['amount']},
 getInstallmentPlans:{name:'kashier_get_sandbox_installment_plans',kind:'plans',path:'/merchant/installments/plans',keys:['amount','currency','fiId']},
 listWebhookEvents:{name:'kashier_list_sandbox_webhook_events',kind:'events',path:'/v2/webhooks/events',keys:[]},
 listDiscountNames:{name:'kashier_list_sandbox_discounts',kind:'discounts',path:'/v2/discounts',keys:[]},
 listPayoutSchedulers:{name:'kashier_list_sandbox_payout_schedulers',kind:'list',path:'/v2/transfers/schedulers',keys:['page'],financial:true,listKey:'schedulers',idKey:'schedulerId',fields:schedulerFields},
 getPayoutScheduler:{name:'kashier_get_sandbox_payout_scheduler',kind:'detail',path:'/v2/transfers/schedulers/{id}',keys:['id'],financial:true,idKey:'schedulerId',fields:schedulerFields},
 listTransferBatches:{name:'kashier_list_sandbox_transfer_batches',kind:'list',path:'/v2/transfers/batch',keys:['page'],financial:true,listKey:'batches',idKey:'batchId',fields:batchFields},
 getTransferByMerchantTransferId:{name:'kashier_get_sandbox_transfer_by_merchant_id',kind:'detail',path:'/v2/transfers/merchant-transfer-id/{id}',keys:['id'],financial:true,idKey:'merchantTransferId',fields:transferFields,root:true}
});
export const extendedTools=Object.freeze(Object.entries(configMap).map(([operation,d])=>Object.freeze({operation,name:d.name,kind:d.kind})));
function verifiedRow(c,row,d,expected){
 if(!obj(row))shape(row);
 if(row.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(!id(row[d.idKey])||(expected!==undefined&&row[d.idKey]!==expected))throw new SafeDiagnostic('IDENTITY_MISMATCH');
 return select(row,d.fields);
}
export async function readExtended(c,operation,input={},fetcher=fetch){
 if(!Object.hasOwn(configMap,operation))throw Error('Unsupported operation');
 const d=configMap[operation];guard(c,d.financial);
 if(!obj(input)||Object.keys(input).some(k=>!d.keys.includes(k)))throw Error('Unexpected input');
 const q=new URLSearchParams();let path=d.path;
 const installment=d.kind==='banks'||d.kind==='plans';
 if(installment){
  if(!id(c.merchantId))throw Error('Invalid configured merchant ID');
  q.set('mid',c.merchantId);q.set('amount',amount(input.amount));
  if(d.kind==='plans'){
   if(!id(input.fiId)||!['EGP','USD','EUR','GBP'].includes(input.currency))throw Error('Invalid bank or currency');
   q.set('currency',input.currency);q.set('fiId',input.fiId);
  }
 }
 if(d.kind==='list'){q.set('page',String(page(input.page)));q.set('limit','20');}
 if(d.kind==='detail'){if(!id(input.id))throw Error('Invalid ID');path=path.replace('{id}',encodeURIComponent(input.id));}
 // Installment routes explicitly use no Authorization header.
 const raw=await getJson(path+(q.size?'?'+q:''),installment?undefined:c.secretKey,fetcher);
 const base={mode:'test',financialExecutionEnabled:false};
 if(d.kind==='banks'){
  const r=raw?.response;const items=rows(r?.banks,100).map(v=>select(requireFields(v,['banknSystemID','bankNameEn']),['banknSystemID','bankNameEn','bankNameAr','bankAbbreviation','minimunInstallmentAmount','planFinancing']));
  return {...base,items,availability:select(r,['allowValu','allowOcto','allowSouhoola']),providerScoped:true};
 }
 if(d.kind==='plans'){
  const items=rows(raw?.response?.bankPlans,100).map(v=>{
   requireFields(v,['Bank system ID']);if(v['Bank system ID']!==input.fiId)throw new SafeDiagnostic('IDENTITY_MISMATCH');
   return {...select(v,['Bank system ID','Bank Name EN','Bank Name AR','Bank Abbreviation','Minimum installment amount']),
    plans:rows(v.plans,100).map(p=>select(requireFields(p,['Duration','Installment amount per month']),['Plan Financing','Merchant Plan ID','Name EN','Name AR','Duration','Full Amount / Original amount','Bank Interest Rate','Installment amount per month','Authorization Amount']))};
  });
  return {...base,items,requestedCurrency:input.currency,providerScoped:true,quoteVerified:false};
 }
 if(d.kind==='events'){
  // Observed sandbox envelope: body[], in addition to the documented root array.
  const events=Array.isArray(raw)?raw:obj(raw)&&raw.data===undefined&&Array.isArray(raw.body)?raw.body:shape(raw);
  return {...base,items:rows(events,100).map(v=>{
   requireFields(v,['value','label','resource']);
   // Catalog metadata is descriptive, not an authorization allowlist.
   // Preserve future provider identifiers literally, including case and spaces.
   const eventToken=x=>typeof x==='string'&&x.length<=128&&/^[A-Za-z0-9][A-Za-z0-9_.: -]*$/.test(x)&&x===x.trim();
   if(typeof v.label!=='string'||!v.label.trim()||/[\u0000-\u001f\u007f]/.test(v.label)||!eventToken(v.resource)||!eventToken(v.value))shape(v);
   return select(v,['value','label','resource']);
  })};
 }
 if(d.kind==='discounts')return {...base,items:rows(raw?.data,100).map(v=>{
   requireFields(v,['id','discountName','active']);if(!id(v.id)||typeof v.active!=='boolean')shape(v);
   return select(v,['id','discountName','active']);
 }),providerScoped:true,merchantIdentityVerified:false};
 if(d.kind==='list')return {...base,items:rows(raw?.data?.[d.listKey]).map(v=>verifiedRow(c,v,d)),pagination:obj(raw?.pagination)?select(raw.pagination,['total','page','limit','pages']):null};
 return {...base,item:verifiedRow(c,d.root?raw:raw?.data,d,input.id)};
}
