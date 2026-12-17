import test from 'node:test';
import assert from 'node:assert/strict';
import {readSettlementReporting} from '../src/settlement-reporting.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',financialReads:true};
const win={windowId:'W1',merchantId:c.merchantId,status:'closed',totalOriginalAmount:100,totalSettlementAmount:95,private:'secret'};
const batch={batchId:'B1',totalOriginalAmount:100,totalFees:4,totalVat:1,totalSettlementAmount:95,private:'secret'};
const mock=(path,body)=>async(url,opts)=>{assert.equal(url,'https://test-api.kashier.io'+path);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,c.secretKey);return Response.json(body);};
const root='/v3/payment/settlement/windows';
test('settlement windows enforce merchant, status and pagination without bank receipt claims',async()=>{
 const path=root+'?page=1&limit=20&status=closed';
 const r=await readSettlementReporting(c,'listSettlementWindows',{status:'closed'},mock(path,{data:[win],pagination:{total:1,page:1}}));
 assert.deepEqual(r.items,[{windowId:'W1',status:'closed',totalOriginalAmount:100,totalSettlementAmount:95}]);assert.equal(r.bankReceiptVerified,false);
 for(const data of [[{...win,merchantId:undefined}],[{...win,status:'open'}],[win,win],Array(21).fill(win)])await assert.rejects(readSettlementReporting(c,'listSettlementWindows',{status:'closed'},mock(path,{data})));
});
test('settlement window detail binds batch rows to verified parent and rejects conflicts',async()=>{
 const r=await readSettlementReporting(c,'getSettlementWindow',{windowId:'W1'},mock(root+'/W1',{data:{...win,batches:[batch]}}));
 assert.equal(r.item.batches[0].batchId,'B1');assert.ok(!JSON.stringify(r).includes('secret'));
 for(const batches of [[{...batch,merchantId:'other'}],[{...batch,windowId:'other'}],[batch,batch]])await assert.rejects(readSettlementReporting(c,'getSettlementWindow',{windowId:'W1'},mock(root+'/W1',{data:{...win,batches}})));
});
test('settlement batch requires parent membership before child read and rejects conflicting amounts',async()=>{
 let calls=0;
 const fetcher=(b,child)=>async(url,opts)=>{calls++;return url.endsWith('/W1')?mock(root+'/W1',{data:{...win,batches:b}})(url,opts):mock(root+'/W1/batches/B1',{data:child})(url,opts);};
 const i={windowId:'W1',batchId:'B1'};
 const r=await readSettlementReporting(c,'getSettlementWindowBatch',i,fetcher([batch],batch));assert.equal(r.parentOwnershipVerified,true);assert.equal(calls,2);
 calls=0;await assert.rejects(readSettlementReporting(c,'getSettlementWindowBatch',i,fetcher([],batch)));assert.equal(calls,1);
 await assert.rejects(readSettlementReporting(c,'getSettlementWindowBatch',i,fetcher([batch],{...batch,totalFees:5})));
 await assert.rejects(readSettlementReporting(c,'getSettlementWindowBatch',i,fetcher([batch],{...batch,merchantId:'other'})));
});
test('settled transaction reporting strips unbound summary and denies missing ownership or unsafe input',async()=>{
 const path='/v2/aggregator/settlement-transactions?page=1&limit=20';
 const v={transactionId:'TX1',merchantId:c.merchantId,amount:100,currency:'EGP',sourceOfFunds:{token:'secret'}};
 const r=await readSettlementReporting(c,'listSettledTransactions',{},mock(path,{body:[v],summary:{secret:'private'}}));
 assert.deepEqual(r.items,[{transactionId:'TX1',amount:100,currency:'EGP'}]);assert.equal(r.summaryOmitted,true);
 await assert.rejects(readSettlementReporting(c,'listSettledTransactions',{},mock(path,{body:[{...v,merchantId:undefined}]})));
 const never=()=>assert.fail('no network');
 for(const p of [{financialReads:false},{mode:'live'},{secretKey:'ksk_live_fake'}])await assert.rejects(readSettlementReporting({...c,...p},'listSettledTransactions',{},never));
 for(const i of [{action:'export'},{page:0},{search:'anything'}])await assert.rejects(readSettlementReporting(c,'listSettledTransactions',i,never));
 await assert.rejects(readSettlementReporting(c,'getSettlementBatch',{batchId:'B1'},never));
});
