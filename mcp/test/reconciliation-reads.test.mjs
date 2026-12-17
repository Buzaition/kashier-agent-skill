import test from 'node:test';
import assert from 'node:assert/strict';
import {readReconciliation,reconciliationTools} from '../src/reconciliation-reads.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true,financialReads:true};
const mock=routes=>async(url,o)=>{
 const u=new URL(url);assert.equal(u.origin,'https://test-api.kashier.io');assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,c.secretKey);
 const k=u.pathname+u.search;assert.ok(Object.hasOwn(routes,k),k);return new Response(JSON.stringify(routes[k]));
};
const row={_id:'P1',merchantId:c.merchantId,merchantOrderId:'O1',transactionId:'TX1',status:'SUCCESS',amount:100,email:'private@example.com',sourceOfFunds:{cardDataToken:'private'}};
test('page payments check parent and merchant, minimize all returned records',async()=>{
 const r=await readReconciliation(c,'listPaymentPagePayments',{id:'PAGE1'},mock({'/v2/paymentPage/PAGE1':{body:{_id:'PAGE1',merchantId:c.merchantId}},'/v2/paymentPage/PAGE1/payments?page=1&limit=20':{body:[row],pagination:{total:1}}}));
 assert.equal(r.items[0].amount,100);assert.equal(r.fulfillmentVerified,false);assert.ok(!JSON.stringify(r).includes('private'));
});
test('payment and transaction detail require exact record identity',async()=>{
 for(const [op,key,path] of [['getPaymentPagePayment','O1','/v2/paymentPage/transactions/O1'],['getTransactionDetails','TX1','/v2/aggregator/transactions/TX1']]){
 const r=await readReconciliation(c,op,{id:key},mock({[path]:{body:row}}));assert.equal(r.item.status,'SUCCESS');assert.ok(!JSON.stringify(r).includes('private'));
 await assert.rejects(readReconciliation(c,op,{id:key},mock({[path]:{body:{...row,merchantId:'other'}}})));
 }
});
test('settlement reads enforce parent ownership and never authorize settlement',async()=>{
 const settlement={...row,settlementAmount:95,accountId:'private'};
 const r=await readReconciliation(c,'listEligibleInstantSettlementTransactions',{},mock({'/v3/payment/instant-settlements/instant/eligible-transactions?page=1&limit=20':{data:[settlement]}}));
 assert.equal(r.items[0].settlementAmount,95);assert.equal(r.settlementAuthorized,false);assert.ok(!JSON.stringify(r).includes('private'));
 const detail=await readReconciliation(c,'listInstantSettlementRequestTransactions',{id:'ISR-1'},mock({'/v3/payment/instant-settlements/instant-requests/ISR-1':{data:{id:'ISR-1',merchantId:c.merchantId}},'/v3/payment/instant-settlements/instant-requests/ISR-1/transactions?page=1&limit=20':{data:[settlement]}}));
 assert.equal(detail.items.length,1);
 await assert.rejects(readReconciliation(c,'listEligibleInstantSettlementTransactions',{},mock({'/v3/payment/instant-settlements/instant/eligible-transactions?page=1&limit=20':{data:[{transactionId:'TX1'}]}})));
});
test('reconciliation tools deny unsafe inputs and oversized responses',async()=>{
 const never=()=>assert.fail('no network');
 assert.equal(reconciliationTools.length,5);
 await assert.rejects(readReconciliation({...c,merchantReads:false},'getTransactionDetails',{id:'TX1'},never));
 await assert.rejects(readReconciliation({...c,financialReads:false},'listEligibleInstantSettlementTransactions',{},never));
 await assert.rejects(readReconciliation(c,'getTransactionDetails',{id:'../TX1'},never));
 await assert.rejects(readReconciliation(c,'listEligibleInstantSettlementTransactions',{page:0},never));
 await assert.rejects(readReconciliation(c,'listEligibleInstantSettlementTransactions',{},mock({'/v3/payment/instant-settlements/instant/eligible-transactions?page=1&limit=20':{data:Array(21).fill(row)}})));
});
