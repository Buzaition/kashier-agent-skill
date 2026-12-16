import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {getMerchantResource} from './merchant-resources.mjs';
import {readFinancialResource} from './financial-reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';

const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const scalar=v=>typeof v==='string'&&v.length<=160||typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean';
const select=(v,keys)=>obj(v)?Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)&&scalar(v[k])).map(k=>[k,v[k]])):null;
const shape=v=>{throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});};
function rows(v){if(!Array.isArray(v))shape(v);if(v.length>20)throw new SafeDiagnostic('PAGE_LIMIT');return v;}
function verify(c,v,key,expected){
 if(!obj(v))shape(v);
 if(v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(!id(v[key])||(expected!==undefined&&v[key]!==expected))throw new SafeDiagnostic('IDENTITY_MISMATCH');
}
const pageFields=['_id','merchantOrderId','amount','subAmount','tax','paymentMethod','status','date'];
const txFields=['transactionId','merchantOrderId','method','currency','paymentChannel','status','paymentStatus','date','trxType','transactionResponseCode','isReversed','isVoided'];
const settlementFields=['transactionId','amount','settlementAmount','method','channel','transactionDate','rfsDate','selected','unselectedAt'];
const pagFields=['total','page','limit','pages','totalPages'];
const defs=Object.freeze({
 listPaymentPagePayments:{name:'kashier_list_sandbox_payment_page_payments',kind:'pageList',keys:['id','page']},
 getPaymentPagePayment:{name:'kashier_get_sandbox_payment_page_payment',kind:'pageDetail',keys:['id']},
 getTransactionDetails:{name:'kashier_get_sandbox_transaction',kind:'transaction',keys:['id']},
 listEligibleInstantSettlementTransactions:{name:'kashier_list_sandbox_eligible_settlement_transactions',kind:'eligible',keys:['page'],financial:true},
 listInstantSettlementRequestTransactions:{name:'kashier_list_sandbox_settlement_request_transactions',kind:'requestList',keys:['id','page'],financial:true}
});
export const reconciliationTools=Object.freeze(Object.entries(defs).map(([operation,d])=>Object.freeze({operation,name:d.name,kind:d.kind})));
export async function readReconciliation(c,operation,input={},fetcher=fetch){
 if(!Object.hasOwn(defs,operation))throw Error('Unsupported operation');
 const d=defs[operation],s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!(d.financial?s.sandboxFinancialReadsEnabled:s.sandboxMerchantReadsEnabled))throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!obj(input)||Object.keys(input).some(k=>!d.keys.includes(k)))throw Error('Unexpected input');
 if(d.keys.includes('id')&&!id(input.id))throw Error('Invalid ID');
 const page=input.page??1;
 if(!Number.isSafeInteger(page)||page<1||page>1000)throw Error('Invalid page');
 const q=new URLSearchParams({page:String(page),limit:'20'});
 const base={mode:'test',financialExecutionEnabled:false,fulfillmentVerified:false};
 let path;
 switch(d.kind){
 case 'pageList':
   // Check parent ownership before reading child payments.
   await getMerchantResource(c,'payment_pages',input.id,fetcher);
   path='/v2/paymentPage/'+encodeURIComponent(input.id)+'/payments?'+q;break;
 case 'pageDetail':path='/v2/paymentPage/transactions/'+encodeURIComponent(input.id);break;
 case 'transaction':path='/v2/aggregator/transactions/'+encodeURIComponent(input.id);break;
 case 'eligible':path='/v3/payment/instant-settlements/instant/eligible-transactions?'+q;break;
 case 'requestList':
   await readFinancialResource(c,'getInstantSettlementRequest',{id:input.id},fetcher);
   path='/v3/payment/instant-settlements/instant-requests/'+encodeURIComponent(input.id)+'/transactions?'+q;break;
 }
 const raw=await getJson(path,c.secretKey,fetcher);
 if(d.kind==='pageDetail'||d.kind==='transaction'){
   const v=raw?.body;verify(c,v,d.kind==='transaction'?'transactionId':'merchantOrderId',input.id);
   return {...base,item:select(v,d.kind==='transaction'?txFields:pageFields)};
 }
 if(d.kind==='pageList'){
   const items=rows(raw?.body).map(v=>{verify(c,v,'_id');return select(v,pageFields);});
   return {...base,items,pagination:select(raw?.pagination,pagFields)};
 }
 // Strict tenant validation is intentional even if documented rows omit merchantId.
 // Never infer eligibility or settlement authorization from an unverified record.
 const items=rows(raw?.data).map(v=>{verify(c,v,'transactionId');return select(v,settlementFields);});
 return {...base,items,pagination:select(raw?.pagination,pagFields),settlementAuthorized:false};
}
