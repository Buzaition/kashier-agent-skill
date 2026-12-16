import { configurationStatus } from './core.mjs';
import { getJson } from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';

// Fixed documented routes only; no user-supplied URL or arbitrary request options.
const resources=Object.freeze({
  "payment_links": {
    "path": "/v2/payment-link",
    "listId": "listPaymentLinks",
    "getId": "getPaymentLink",
    "listKey": "data",
    "getKey": "data",
    "idKey": "paymentLinkId",
    "fields": [
      "_id",
      "paymentLinkId",
      "currency",
      "totalAmount",
      "availableAmountForRefund",
      "state",
      "paymentStatus",
      "paymentType",
      "isDeleted",
      "isSuspendedPayment",
      "creationDate"
    ]
  },
  "payment_pages": {
    "path": "/v2/paymentPage",
    "listId": "listPaymentPages",
    "getId": "getPaymentPage",
    "listKey": "body",
    "getKey": "body",
    "idKey": "_id",
    "fields": [
      "_id",
      "linkId",
      "type",
      "currency",
      "isPublished",
      "totalPaidAmount",
      "totalPaymentCount",
      "totalPendingCount",
      "creationDate"
    ]
  },
  "customers": {
    "path": "/v2/customers",
    "listId": "listCustomers",
    "getId": "getCustomer",
    "listKey": "body",
    "getKey": "body",
    "idKey": "_id",
    "fields": [
      "_id",
      "customerId",
      "createdAt",
      "updatedAt"
    ]
  },
  "products": {
    "path": "/v2/products",
    "listId": "listProducts",
    "getId": "getProduct",
    "listKey": "data",
    "getKey": "data",
    "idKey": "_id",
    "fields": [
      "_id",
      "name",
      "sku",
      "price",
      "currency",
      "status",
      "createdAt",
      "updatedAt"
    ]
  },
  "categories": {
    "path": "/v2/category",
    "listId": "listCategories",
    "getId": "getCategory",
    "listKey": "data",
    "getKey": "body",
    "idKey": "_id",
    "fields": [
      "_id",
      "name",
      "createdAt",
      "updatedAt"
    ]
  }
});
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const scalar=v=>typeof v==='string'&&v.length<=200||typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean';
function select(v,keys){
  if(!isObject(v))throw Error('Unexpected response record');
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)&&scalar(v[k])).map(k=>[k,v[k]]));
}
function resource(c,kind){
  if(c.mode!=='test'||!c.merchantId||!configurationStatus(c).testSecretConfigured||c.merchantReads!==true)
    throw new SafeDiagnostic('CONFIG_REQUIRED');
  if(!Object.hasOwn(resources,kind))throw Error('Unsupported resource');
  return resources[kind];
}
function sanitized(c,d,row){
  if(!isObject(row))throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(row)});
  if(row.merchantId!==c.merchantId)throw new SafeDiagnostic('MERCHANT_MISMATCH',{shape:responseShape(row)});
  if(!validId(row[d.idKey]))throw new SafeDiagnostic('IDENTITY_MISMATCH',{shape:responseShape(row)});
  return select(row,d.fields);
}
export async function listMerchantResource(c,kind,{page=1}={},fetcher=fetch){
  const d=resource(c,kind);
  if(!Number.isSafeInteger(page)||page<1||page>1000)throw Error('Invalid page');
  const q=new URLSearchParams({page:String(page),limit:'20'});
  if(kind==='categories')q.set('sortBy','name');
  const response=await getJson(d.path+'?'+q,c.secretKey,fetcher);
  let raw=kind==='customers'?response?.body?.customers:response?.[d.listKey];
  // Observed on the test API: product lists return body[] instead of documented data[].
  // Accept only the two known, mutually exclusive envelopes; all row checks remain.
  if(kind==='products'&&response?.body!==undefined){
    if(response.data!==undefined||!Array.isArray(response.body))
      throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(response)});
    raw=response.body;
  }
  // Observed category envelope is data.docs with pagination in data.
  // Do not infer a list from an arbitrary object or accept ambiguous envelopes.
  const nestedCategories=kind==='categories'&&isObject(response?.data);
  if(nestedCategories){
    if(response.body!==undefined||response.pagination!==undefined||!Array.isArray(response.data.docs))
      throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(response)});
    raw=response.data.docs;
  }
  if(!Array.isArray(raw))throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(response)});
  if(raw.length>20)throw new SafeDiagnostic('PAGE_LIMIT');
  const items=raw.map(row=>sanitized(c,d,row));
  const p=kind==='customers'?response.body:nestedCategories?response.data:response.pagination;
  return {mode:'test',page,items,pagination:isObject(p)?select(p,['total','totalCustomers','page','limit','pages','totalPages','hasNextPage','hasPrevPage','nextPage','prevPage']):null};
}
export async function getMerchantResource(c,kind,id,fetcher=fetch){
  const d=resource(c,kind);
  if(!validId(id))throw Error('Invalid resource ID');
  const raw=await getJson(d.path+'/'+encodeURIComponent(id),c.secretKey,fetcher);
  const row=raw?.[d.getKey];
  if(!isObject(row)||row[d.idKey]!==id)throw new SafeDiagnostic('IDENTITY_MISMATCH',{shape:responseShape(row)});
  return {mode:'test',item:sanitized(c,d,row)};
}
