import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectSession,verifyPayment,verifyRefund,minorUnits} from '../src/payment-verification.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true,financialReads:true};
const input={sessionId:'S1',merchantOrderId:'ORDER-1',amount:'100.00',currency:'EGP'};
const session={sessionId:'S1',merchantId:c.merchantId,merchantOrderId:'ORDER-1',orderId:'O1',status:'PAID',currency:'EGP',amount:100,customer:{email:'private'}};
const capture={transactionId:'TX1',operation:'pay',status:'SUCCESS',amount:'100.00',currency:'EGP',sourceOfFunds:{token:'private'}};
const order={merchantId:c.merchantId,merchantOrderId:'ORDER-1',orderId:'O1',status:'CAPTURED',order:{amount:100,currency:'EGP'},totalRefundedAmount:0,transactions:[capture]};
const mock=(s=session,o=order)=>async(url,opts)=>{
 assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,c.secretKey);
 if(url==='https://test-api.kashier.io/v3/payment/sessions/S1/payment')return new Response(JSON.stringify({data:s}));
 assert.equal(url,'https://test-api.kashier.io/v3/payment/orders?search=ORDER-1');
 return new Response(JSON.stringify({status:'SUCCESS',data:Array.isArray(o)?o:[o]}));
};
test('exact minor units reject malformed and floating point artifacts',()=>{
 assert.equal(minorUnits('100.01'),10001);assert.equal(minorUnits(0),0);
 for(const v of [null,false,-1,'1e2','1.001',' 1','1\n',Infinity,0.1+0.2])assert.equal(minorUnits(v),null);
});
test('session inspection exposes only bound identifiers, amount, currency and state',async()=>{
 const r=await inspectSession(c,{sessionId:'S1'},mock());assert.equal(r.item.merchantOrderId,'ORDER-1');assert.equal(r.item.amount,'100.00');assert.ok(!JSON.stringify(r).includes('private'));
 await assert.rejects(inspectSession(c,{sessionId:'S1'},mock({...session,merchantId:'other'})));
});
test('payment verification requires exact identity and one unrefunded capture',async()=>{
 const r=await verifyPayment(c,input,mock());assert.equal(r.providerCaptureVerified,true);assert.equal(r.fulfillmentVerified,false);assert.ok(!JSON.stringify(r).includes('private'));
 for(const o of [{...order,merchantId:undefined},{...order,orderId:'other'},[order,order],{...order,transactions:[capture,capture]}])await assert.rejects(verifyPayment(c,input,mock(session,o)));
 for(const o of [{...order,totalRefundedAmount:1},{...order,transactions:[capture,{...capture,transactionId:'TX2',status:'PENDING'}]},{...order,transactions:[{...capture,amount:99}]}])assert.equal((await verifyPayment(c,input,mock(session,o))).providerCaptureVerified,false);
 await assert.rejects(verifyPayment(c,{...input,amount:'99.00'},mock()));
});
test('refund verification matches exact refund transaction and consistent totals',async()=>{
 const rtx={transactionId:'R1',operation:'partial_refund',status:'SUCCESS',amount:40,currency:'EGP'};
 const s={...session,status:'PARTIALLY_REFUNDED'},o={...order,status:'PARTIALLY_REFUNDED',totalRefundedAmount:40,transactions:[capture,rtx]};
 const i={...input,refundTransactionId:'R1',refundAmount:'40.00'};
 assert.equal((await verifyRefund(c,i,mock(s,o))).providerRefundVerified,true);
 assert.equal((await verifyRefund(c,{...i,refundTransactionId:'R2'},mock(s,o))).providerRefundVerified,false);
 assert.equal((await verifyRefund(c,{...i,refundAmount:'39.00'},mock(s,o))).providerRefundVerified,false);
 assert.equal((await verifyRefund(c,i,mock(s,{...o,totalRefundedAmount:41}))).providerRefundVerified,false);
 const full={...rtx,operation:'refund',amount:100};
 assert.equal((await verifyRefund(c,{...i,refundAmount:'100.00'},mock({...session,status:'REFUNDED'},{...order,status:'REFUNDED',totalRefundedAmount:100,transactions:[capture,full]}))).providerRefundVerified,true);
});
test('verification requires both read opt-ins and refuses live credentials and malformed input',async()=>{
 const never=()=>assert.fail('no network');
 for(const p of [{financialReads:false},{merchantReads:false},{mode:'live'},{secretKey:'ksk_live_fake'}])await assert.rejects(verifyPayment({...c,...p},input,never));
 await assert.rejects(verifyPayment(c,{...input,sessionId:'../other'},never));
 await assert.rejects(verifyPayment(c,{...input,execute:true},never));
});
