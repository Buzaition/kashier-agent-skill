import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
const definitions=Object.freeze({
  "getAccountInfo": {
    "name": "kashier_get_sandbox_account_info",
    "path": "/v2/account",
    "list": true,
    "paged": false,
    "at": [
      "data"
    ],
    "ids": [
      "accountId"
    ],
    "fields": [
      "accountId",
      "totalBalance",
      "availableBalance",
      "lastTransfer",
      "totalBalanceBeforeLastTransfer",
      "lastTransferDate",
      "createdAt",
      "updatedAt"
    ]
  },
  "listBalanceAccountsOverview": {
    "name": "kashier_list_sandbox_balance_accounts",
    "path": "/v2/account/overview/accounts-list",
    "list": true,
    "paged": true,
    "at": [
      "data"
    ],
    "ids": [
      "accountId"
    ],
    "fields": [
      "accountId",
      "totalBalance",
      "availableBalance",
      "lastTransfer",
      "totalBalanceBeforeLastTransfer",
      "lastTransferDate",
      "createdAt",
      "updatedAt"
    ]
  },
  "getBalanceAccountDetails": {
    "name": "kashier_get_sandbox_balance_account",
    "path": "/v2/account/{accountId}",
    "at": [
      "data"
    ],
    "ids": [
      "accountId"
    ],
    "fields": [
      "accountId",
      "totalBalance",
      "availableBalance",
      "lastTransfer",
      "totalBalanceBeforeLastTransfer",
      "lastTransferDate",
      "createdAt",
      "updatedAt"
    ]
  },
  "listTransfers": {
    "name": "kashier_list_sandbox_transfers",
    "path": "/v2/transfers",
    "list": true,
    "paged": true,
    "at": [
      "data",
      "transfers"
    ],
    "ids": [
      "id"
    ],
    "fields": [
      "id",
      "transferId",
      "amount",
      "method",
      "status",
      "createdAt",
      "updatedAt",
      "initiatedCount",
      "inTransitCount",
      "transferredCount",
      "failedCount",
      "transfersCount"
    ]
  },
  "getTransferDetails": {
    "name": "kashier_get_sandbox_transfer",
    "path": "/v2/transfers/{transferId}",
    "at": [],
    "ids": [
      "transferId"
    ],
    "fields": [
      "id",
      "transferId",
      "amount",
      "method",
      "status",
      "createdAt",
      "updatedAt",
      "initiatedCount",
      "inTransitCount",
      "transferredCount",
      "failedCount",
      "transfersCount"
    ]
  },
  "listBeneficiaries": {
    "name": "kashier_list_sandbox_beneficiaries",
    "path": "/v2/parties",
    "list": true,
    "paged": true,
    "at": [
      "body",
      "customers"
    ],
    "pagination": [
      "body"
    ],
    "ids": [
      "_id"
    ],
    "fields": [
      "_id",
      "customerId",
      "type",
      "transferMethod",
      "createdAt",
      "updatedAt"
    ],
    "beneficiary": true
  },
  "getBeneficiary": {
    "name": "kashier_get_sandbox_beneficiary",
    "path": "/v2/parties/{id}",
    "at": [
      "body"
    ],
    "ids": [
      "_id"
    ],
    "fields": [
      "_id",
      "customerId",
      "type",
      "transferMethod",
      "createdAt",
      "updatedAt"
    ],
    "beneficiary": true
  },
  "listInstantSettlementRequests": {
    "name": "kashier_list_sandbox_instant_settlements",
    "path": "/v3/payment/instant-settlements/instant-requests",
    "list": true,
    "paged": true,
    "at": [
      "data"
    ],
    "ids": [
      "id"
    ],
    "fields": [
      "id",
      "requestId",
      "status",
      "totalAmount",
      "totalSettlementAmount",
      "totalRateFees",
      "flatFees",
      "vat",
      "totalFees",
      "netTransferAmount",
      "transactionsCount",
      "createdAt",
      "updatedAt"
    ]
  },
  "getInstantSettlementRequest": {
    "name": "kashier_get_sandbox_instant_settlement",
    "path": "/v3/payment/instant-settlements/instant-requests/{id}",
    "at": [
      "data"
    ],
    "ids": [
      "id",
      "requestId"
    ],
    "fields": [
      "id",
      "requestId",
      "status",
      "totalAmount",
      "totalSettlementAmount",
      "totalRateFees",
      "flatFees",
      "vat",
      "totalFees",
      "netTransferAmount",
      "transactionsCount",
      "createdAt",
      "updatedAt"
    ]
  }
});
export const financialTools=Object.freeze(Object.entries(definitions).map(([operation,d])=>Object.freeze({operation,name:d.name,list:!!d.list,paged:!!d.paged})));
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const scalar=v=>typeof v==='string'&&v.length<=160||typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean';
const select=(v,fields)=>Object.fromEntries(fields.filter(k=>Object.hasOwn(v,k)&&scalar(v[k])).map(k=>[k,v[k]]));
const at=(v,keys)=>keys.reduce((x,k)=>x?.[k],v);
export async function readFinancialResource(c,operation,input={},fetcher=fetch){
 if(c.mode!=='test'||!c.merchantId||!configurationStatus(c).testSecretConfigured||c.financialReads!==true)throw Error('Test credentials and explicit financial read opt-in required');
 if(!Object.hasOwn(definitions,operation))throw Error('Unsupported operation');
 const d=definitions[operation];
 const keys=d.list?(d.paged?['page']:[]):['id'];
 if(Object.keys(input).some(k=>!keys.includes(k)))throw Error('Unexpected input');
 const q=new URLSearchParams();
 let path=d.path;
 if(d.paged){const page=input.page??1;if(!Number.isSafeInteger(page)||page<1||page>1000)throw Error('Invalid page');q.set('page',String(page));q.set('limit','20');}
 if(!d.list){if(!validId(input.id))throw Error('Invalid resource ID');path=path.replace(/\{[^}]+\}/,encodeURIComponent(input.id));}
 if(d.beneficiary)q.set('type','beneficiary');
 const raw=await getJson(path+(q.size?'?'+q:''),c.secretKey,fetcher);
 const rows=at(raw,d.at);
 const project=row=>{
   if(!object(row)||row.merchantId!==c.merchantId||!d.ids.some(k=>validId(row[k])))throw Error('Merchant or identity mismatch');
   if(d.beneficiary&&row.type!=='beneficiary')throw Error('Wrong party type');
   if(!d.list&&!d.ids.some(k=>row[k]===input.id))throw Error('Resource ID mismatch');
   return select(row,d.fields);
 };
 if(!d.list)return {mode:'test',item:project(rows),financialExecutionEnabled:false};
 if(!Array.isArray(rows)||rows.length>20)throw Error('Unexpected or oversized list');
 const p=at(raw,d.pagination??['pagination']);
 return {mode:'test',items:rows.map(project),pagination:object(p)?select(p,['total','totalCustomers','page','limit','pages','totalPages','hasNextPage']):null,financialExecutionEnabled:false};
}
