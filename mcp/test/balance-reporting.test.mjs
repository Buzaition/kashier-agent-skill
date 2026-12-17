import test from 'node:test';
import assert from 'node:assert/strict';
import {readBalanceReporting} from '../src/balance-reporting.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',financialReads:true};
const account={accountId:'A1',merchantId:c.merchantId,totalBalance:100,availableBalance:90,payoutMethod:{accountNumber:'private'}};
const mock=routes=>async(url,opts)=>{assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,c.secretKey);assert.ok(url.startsWith('https://test-api.kashier.io/'));const path=url.slice('https://test-api.kashier.io'.length);assert.ok(Object.hasOwn(routes,path),path);return Response.json(routes[path]);};
test('account overview exposes only exact owned balance fields without payout details',async()=>{
 const path='/v2/account/overview/A1';
 const r=await readBalanceReporting(c,'getBalanceAccountOverview',{accountId:'A1'},mock({[path]:{data:account}}));
 assert.deepEqual(r.item,{accountId:'A1',totalBalance:100,availableBalance:90});assert.equal(r.currencyInferred,false);
 for(const v of [{...account,merchantId:undefined},{...account,accountId:'A2'},{...account,totalBalance:'100'}])await assert.rejects(readBalanceReporting(c,'getBalanceAccountOverview',{accountId:'A1'},mock({[path]:{data:v}})));
});
test('statement and hold reads require parent ownership and exact child account',async()=>{
 const record={id:'R1',accountId:'A1',amount:-10,operation:'debit',comment:'private',reason:'private'};
 const hold={id:'H1',accountId:'A1',amount:10,currency:'EGP',status:'active'};
 const rpath='/v2/account/A1/records?page=1&limit=20',hpath='/v2/hold/account/A1?page=1&limit=20';
 const r=await readBalanceReporting(c,'listBalanceAccountRecords',{accountId:'A1'},mock({'/v2/account/A1':{data:account},[rpath]:{data:[record],pagination:{total:1}}}));
 assert.deepEqual(r.items,[{id:'R1',accountId:'A1',amount:-10,operation:'debit'}]);assert.equal(r.parentOwnershipVerified,true);
 const h=await readBalanceReporting(c,'listBalanceAccountHolds',{accountId:'A1'},mock({'/v2/account/A1':{data:account},[hpath]:{data:[hold],total:1,page:1,limit:20}}));
 assert.deepEqual(h.items,[hold]);assert.equal(h.pagination.total,1);
 for(const data of [[{...record,accountId:'A2'}],[{...record,merchantId:'OTHER'}],[record,record],Array(21).fill(record)])await assert.rejects(readBalanceReporting(c,'listBalanceAccountRecords',{accountId:'A1'},mock({'/v2/account/A1':{data:account},[rpath]:{data}})));
 await assert.rejects(readBalanceReporting(c,'listBalanceAccountHolds',{accountId:'A1'},mock({'/v2/account/A1':{data:{...account,merchantId:'OTHER'}}})));
});
test('account search checks every result against owned account detail and omits names',async()=>{
 const path='/v2/account/search?q=&limit=5';
 const r=await readBalanceReporting(c,'searchBalanceAccounts',{query:''},mock({[path]:{data:[{accountId:'A1',accountName:'private'}]},'/v2/account/A1':{data:account}}));
 assert.deepEqual(r.items,[{accountId:'A1'}]);assert.ok(!JSON.stringify(r).includes('private'));
 const empty=await readBalanceReporting(c,'searchBalanceAccounts',{query:''},mock({[path]:{data:[]}}));assert.deepEqual(empty.items,[]);
 await assert.rejects(readBalanceReporting(c,'searchBalanceAccounts',{query:''},mock({[path]:{data:[{accountId:'A1'}]},'/v2/account/A1':{data:{...account,merchantId:'OTHER'}}})));
 await assert.rejects(readBalanceReporting(c,'searchBalanceAccounts',{query:''},mock({[path]:{data:Array(6).fill({accountId:'A1'})}})));
});
test('balance tools refuse non-test settings, unsupported operations and export inputs',async()=>{
 const never=()=>assert.fail('no network');
 for(const p of [{financialReads:false},{mode:'live'},{secretKey:'ksk_live_fake'}])await assert.rejects(readBalanceReporting({...c,...p},'searchBalanceAccounts',{query:''},never));
 for(const i of [{accountId:'../A1'},{accountId:'A1',action:'export'},{accountId:'A1',page:0}])await assert.rejects(readBalanceReporting(c,'listBalanceAccountRecords',i,never));
 await assert.rejects(readBalanceReporting(c,'getPrimaryAccountPayoutMethod',{},never));
});
