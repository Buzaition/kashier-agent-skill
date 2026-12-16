import { configurationStatus } from './core.mjs';
import { getJson } from './reads.mjs';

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
    throw Error('Explicit opt-in and test merchant credentials required');
  if(!Object.hasOwn(resources,kind))throw Error('Unsupported resource');
  return resources[kind];
}
function sanitized(c,d,row){
  if(!isObject(row)||row.merchantId!==c.merchantId||!validId(row[d.idKey]))throw Error('Resource identity or merchant mismatch');
  return select(row,d.fields);
}
export async function listMerchantResource(c,kind,{page=1}={},fetcher=fetch){
  const d=resource(c,kind);
  if(!Number.isSafeInteger(page)||page<1||page>1000)throw Error('Invalid page');
  const q=new URLSearchParams({page:String(page),limit:'20'});
  if(kind==='categories')q.set('sortBy','name');
  const response=await getJson(d.path+'?'+q,c.secretKey,fetcher);
  const raw=kind==='customers'?response?.body?.customers:response?.[d.listKey];
  if(!Array.isArray(raw)||raw.length>20)throw Error('Unexpected paginated response');
  const items=raw.map(row=>sanitized(c,d,row));
  const p=kind==='customers'?response.body:response.pagination;
  return {mode:'test',page,items,pagination:isObject(p)?select(p,['total','totalCustomers','page','limit','pages','totalPages','hasNextPage']):null};
}
export async function getMerchantResource(c,kind,id,fetcher=fetch){
  const d=resource(c,kind);
  if(!validId(id))throw Error('Invalid resource ID');
  const raw=await getJson(d.path+'/'+encodeURIComponent(id),c.secretKey,fetcher);
  const row=raw?.[d.getKey];
  if(!isObject(row)||row[d.idKey]!==id)throw Error('Resource identity mismatch');
  return {mode:'test',item:sanitized(c,d,row)};
}
