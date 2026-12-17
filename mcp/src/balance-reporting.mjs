// Account reporting only. No mutations, exports, payout credentials or inferred balances.
import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&v.length>=1&&v.length<=128&&/^[A-Za-z0-9_-]+$/.test(v)&&!/\s/.test(v);
const money=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12;
const count=v=>Number.isSafeInteger(v)&&v>=0;
const token=v=>typeof v==='string'&&v.length<=64&&/^[A-Za-z0-9_-]+$/.test(v)&&!/\s/.test(v);
const date=v=>typeof v==='string'&&v.length<=48&&/^\d{4}-\d{2}-\d{2}(?:[T ]|$)/.test(v)&&Number.isFinite(Date.parse(v));
const currency=v=>['EGP','USD','GBP','EUR'].includes(v);
const shape=v=>{throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(v)});};
const mismatch=()=>{throw new SafeDiagnostic('IDENTITY_MISMATCH');};
function rows(v,max=20){if(!Array.isArray(v))shape(v);if(v.length>max)throw new SafeDiagnostic('PAGE_LIMIT');return v;}
function unique(v,key){if(new Set(v.map(x=>x[key])).size!==v.length)mismatch();return v;}
function fields(v,defs){const out={};for(const [k,check] of Object.entries(defs)){if(!Object.hasOwn(v,k))continue;if(!check(v[k]))shape(v);out[k]=v[k];}return out;}
const pag=v=>obj(v)?fields(v,{total:count,page:count,limit:count,pages:count,totalPages:count}):null;
function account(c,v,expected){
 if(!obj(v))shape(v);
 if(v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(v.accountId!==expected)mismatch();
 return {accountId:expected,...fields(v,{totalBalance:money,availableBalance:money,lastTransfer:money,totalBalanceBeforeLastTransfer:money,lastTransferDate:date,currency})};
}
async function parent(c,accountId,fetcher){
 const r=await getJson('/v2/account/'+encodeURIComponent(accountId),c.secretKey,fetcher);
 return account(c,r?.data,accountId);
}
function child(c,v,accountId,hold){
 if(!obj(v))shape(v);
 if(Object.hasOwn(v,'merchantId')&&v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');
 if(v.accountId!==accountId||!id(v.id))mismatch();
 if(!money(v.amount)||(hold&&v.amount<0))shape(v);
 return {id:v.id,accountId,amount:v.amount,...fields(v,hold?{currency,status:token,createdAt:date}:{fees:money,operation:token,status:token,valueDate:date,createdAt:date,originReference:id,currency})};
}
const defs={
 getBalanceAccountOverview:{name:'kashier_get_sandbox_balance_account_overview',kind:'overview',keys:['accountId']},
 listBalanceAccountRecords:{name:'kashier_list_sandbox_balance_records',kind:'records',keys:['accountId','page']},
 listBalanceAccountHolds:{name:'kashier_list_sandbox_balance_holds',kind:'holds',keys:['accountId','page']},
 searchBalanceAccounts:{name:'kashier_search_sandbox_balance_accounts',kind:'search',keys:['query']}
};
export const balanceTools=Object.freeze(Object.entries(defs).map(([operation,d])=>Object.freeze({operation,name:d.name,kind:d.kind})));
const base={mode:'test',financialExecutionEnabled:false,settlementAuthorized:false,bankReceiptVerified:false,currencyInferred:false};
export async function readBalanceReporting(c,operation,input={},fetcher=fetch){
 if(!Object.hasOwn(defs,operation))throw Error('Unsupported operation');
 const d=defs[operation],s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxFinancialReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');
 if(!obj(input)||Object.keys(input).some(k=>!d.keys.includes(k)))throw Error('Unexpected input');
 if(d.keys.includes('accountId')&&!id(input.accountId))throw Error('Invalid account ID');
 const page=input.page??1;
 if(!Number.isSafeInteger(page)||page<1||page>1000)throw Error('Invalid page');
 if(d.kind==='search'){
  if(typeof input.query!=='string'||input.query.length>80||/[\u0000-\u001f\u007f]/.test(input.query))throw Error('Invalid search');
  const q=new URLSearchParams({q:input.query,limit:'5'});
  const raw=await getJson('/v2/account/search?'+q,c.secretKey,fetcher);
  const found=unique(rows(raw?.data,5).map(v=>{if(!obj(v)||!id(v.accountId))mismatch();if(Object.hasOwn(v,'merchantId')&&v.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH');return {accountId:v.accountId};}),'accountId');
  const items=[];
  for(const v of found){await parent(c,v.accountId,fetcher);items.push(v);}
  return {...base,items,resultLimit:5,accountNamesOmitted:true,providerPageOnly:true};
 }
 const accountId=input.accountId,escaped=encodeURIComponent(accountId);
 if(d.kind==='overview'){
  const r=await getJson('/v2/account/overview/'+escaped,c.secretKey,fetcher);
  return {...base,item:account(c,r?.data,accountId)};
 }
 await parent(c,accountId,fetcher);
 const q=new URLSearchParams({page:String(page),limit:'20'});
 const hold=d.kind==='holds';
 const raw=await getJson((hold?'/v2/hold/account/'+escaped:'/v2/account/'+escaped+'/records')+'?'+q,c.secretKey,fetcher);
 const items=unique(rows(raw?.data).map(v=>child(c,v,accountId,hold)),'id');
 return {...base,accountId,parentOwnershipVerified:true,items,pagination:pag(hold?raw:raw?.pagination),providerPageOnly:true};
}
