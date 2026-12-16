import {origin,configurationStatus} from './core.mjs';

import {SafeDiagnostic,safeFetch} from './diagnostics.mjs';

const routes=Object.freeze({banks:'/v2/constants/banks',cities:'/v2/constants/cities',countries:'/v2/constants/countries',industries:'/v2/constants/industries',methods:'/v2/constants/payment-method-definition'});
const limitBytes=8*1024*1024;
export async function getJson(path,secret,fetcher) {
  const headers={Accept:'application/json'};
  if(secret) headers.Authorization=secret;
  const response=await safeFetch(fetcher,origin+path,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(15000)});
  return readJsonResponse(response);
}
export async function readJsonResponse(response) {
  if(!response.ok) {try{await response.body?.cancel();}catch{}throw new SafeDiagnostic('HTTP_ERROR',{status:response.status});}
  const reader=response.body?.getReader();
  if(!reader) throw new SafeDiagnostic('MISSING_BODY',{status:response.status});
  const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
  try {
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limitBytes){await reader.cancel();throw new SafeDiagnostic('BODY_TOO_LARGE',{status:response.status});}text+=decoder.decode(value,{stream:true});}
    text+=decoder.decode();
    return JSON.parse(text);
  } catch(error) {
    if(error instanceof SafeDiagnostic)throw error;
    throw new SafeDiagnostic(error?.name==='TimeoutError'||error?.name==='AbortError'?'TIMEOUT':error instanceof SyntaxError||error instanceof TypeError?'INVALID_JSON':'NETWORK_ERROR',{status:response.status});
  } finally {reader.releaseLock();}
}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const array=v=>{if(!Array.isArray(v))throw Error('Unexpected response shape');return v;};
const clean=v=>typeof v==='string'?v.slice(0,160):typeof v==='number'&&Number.isFinite(v)?v:typeof v==='boolean'?v:undefined;
function project(v,keys){if(!object(v))throw Error('Unexpected record');return Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)&&clean(v[k])!==undefined).map(k=>[k,clean(v[k])]));}
function pageOf(items,page,pageSize){if(!Number.isInteger(page)||page<1||page>1000)throw Error('Invalid page');return {total:items.length,page,pageSize,items:items.slice((page-1)*pageSize,page*pageSize)};}
export async function listConstants(kind,{page=1,query=''}={},fetcher=fetch){
  if(!Object.hasOwn(routes,kind)||typeof query!=='string'||query.length>100||!Number.isInteger(page)||page<1||page>1000)throw Error('Invalid reference request');
  const raw=await getJson(routes[kind],undefined,fetcher);
  let items;
  switch(kind){
    case 'banks':items=array(raw?.bankNames).map(v=>project(v,['en','ar','Abbreviation']));break;
    case 'cities':items=array(raw).map(v=>project(v,['id','governorate_id','city_name_ar','city_name_en','value']));break;
    case 'countries':items=array(raw).map(v=>project(v,['abbreviation2','abbreviation3','name','phone']));break;
    case 'industries':items=array(raw).map(v=>({...project(v,['id','en','ar']),sectors:array(v.sectors??[]).slice(0,50).map(s=>project(s,['en','ar','value'])),sectorsTruncated:(v.sectors??[]).length>50}));break;
    case 'methods':if(!object(raw))throw Error('Unexpected methods response');items=Object.keys(raw).filter(k=>/^[a-zA-Z][a-zA-Z0-9_-]{0,60}$/.test(k)).map(method=>({method}));break;
  }
  const q=query.toLowerCase();
  return pageOf(items.filter(v=>!q||JSON.stringify(v).toLowerCase().includes(q)),page,25);
}
function requireTest(c,order){
  if(c.mode!=='test'||!c.merchantId||!configurationStatus(c).testSecretConfigured)throw Error('Test credentials required');
  if(typeof order!=='string'||!/^mcp-test-[A-Za-z0-9_-]{1,80}$/.test(order))throw Error('Synthetic order reference required');
}
const transactionFields=['transactionId','status','paymentStatus','operation','type','trxType','currency','method','lastStatus','totalAuthorizedAmount','date','transactionResponseCode','reconcilation','isSettled','isVoided','isCancelled'];
export async function lookupSandboxOrder(c,order,{page=1}={},fetcher=fetch){
  requireTest(c,order);
  if(!Number.isInteger(page)||page<1||page>1000)throw Error('Invalid page');
  const query=new URLSearchParams({search:order,page:String(page),limit:'20'});
  const raw=await getJson('/v3/payment/orders?'+query,c.secretKey,fetcher);
  if(raw?.status!=='SUCCESS')throw Error('Order lookup not confirmed');
  const items=array(raw.data).filter(v=>v?.merchantOrderId===order).map(v=>{
    if(v.merchantId!==undefined&&v.merchantId!==c.merchantId)throw Error('Merchant mismatch');
    const tx=array(v.transactions??[]);
    return {...project(v,['merchantOrderId','orderId','status','currency','amount','capturedAmount','refundedAmount']),transactions:tx.slice(0,25).map(t=>project(t,transactionFields)),transactionsTruncated:tx.length>25};
  });
  return {mode:'test',page,items,providerPagination:object(raw.pagination)?project(raw.pagination,['total','page','limit','pages']):null,fulfillmentVerified:false};
}
export async function listSandboxTransactions(c,order,{page=1}={},fetcher=fetch){
  requireTest(c,order);
  if(!Number.isInteger(page)||page<1||page>1000)throw Error('Invalid page');
  const query=new URLSearchParams({search:order,page:String(page),limit:'20'});
  const raw=await getJson('/v2/aggregator/transactions?'+query,c.secretKey,fetcher);
  const items=array(raw?.body).filter(v=>v?.merchantOrderId===order).map(v=>{
    if(v.merchantId!==c.merchantId)throw Error('Merchant mismatch');
    return {...project(v,['merchantOrderId',...transactionFields])};
  });
  return {mode:'test',page,items,providerPagination:object(raw.pagination)?project(raw.pagination,['total','page','limit','pages']):null,fulfillmentVerified:false};
}
