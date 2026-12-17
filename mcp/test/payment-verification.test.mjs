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

test('payment review explains successful unknown operations and unresolved states without leaking raw values',async()=>{
 const unknown={...capture,transactionId:'TX2',operation:'private-operation',status:'SUCCESS'};
 const pending={...capture,transactionId:'TX3',operation:'authorize',status:'PENDING'};
 const r=await verifyPayment(c,input,mock(session,{...order,transactions:[capture,unknown,pending]}));
 assert.equal(r.providerCaptureVerified,false);assert.equal(r.requiresReview,true);
 assert.deepEqual(r.reviewReasons,['OTHER_SUCCESS_ACTIVITY','UNRESOLVED_ACTIVITY']);
 assert.deepEqual(r.blockingActivities,[{operation:'OTHER',status:'SUCCESS',reason:'UNSUPPORTED_SUCCESS_OPERATION'},{operation:'authorize',status:'PENDING',reason:'UNRESOLVED_STATUS'}]);
 assert.deepEqual(r.activityCounts,{transactions:3,successfulPayments:1,successfulRefunds:0});
 assert.ok(!JSON.stringify(r).includes('private'));assert.ok(!JSON.stringify(r).includes('TX2'));
});
test('review diagnostics distinguish refund totals, state and expected transaction mismatches',async()=>{
 const r=await verifyPayment(c,input,mock({...session,status:'PENDING'},{...order,status:'AUTHORIZED',totalRefundedAmount:1}));
 assert.deepEqual(r.reviewReasons,['REFUND_TOTAL_MISMATCH','SESSION_NOT_PAID','ORDER_NOT_CAPTURED','REFUNDS_PRESENT']);
 assert.equal(r.providerCaptureVerified,false);
 const refund=await verifyRefund(c,{...input,refundTransactionId:'R1',refundAmount:'10.00'},mock());
 assert.deepEqual(refund.reviewReasons,['REFUND_STATUS_MISMATCH','REFUND_TRANSACTION_OR_AMOUNT_MISMATCH']);
 const ok=await verifyPayment(c,input,mock());assert.deepEqual(ok.reviewReasons,[]);assert.deepEqual(ok.blockingActivities,[]);
});

const authenticationRows=[
 {transactionId:'AUTH1',operation:'3dsecure_verify',status:'SUCCESS'},
 {transactionId:'AUTH2',operation:'authenticate_payer',status:'PENDING'},
 {transactionId:'AUTH3',operation:'3dsecure_process_acs_result',status:'SUCCESS'}
];
test('observed three-stage 3DS challenge is separated from a verified single capture',async()=>{
 const r=await verifyPayment(c,input,mock(session,{...order,transactions:[...authenticationRows,capture]}));
 assert.equal(r.authenticationPattern,'OBSERVED_3DS_CHALLENGE_COMPLETED');
 assert.equal(r.providerCaptureVerified,true);assert.equal(r.requiresReview,false);
 assert.deepEqual(r.reviewReasons,[]);assert.deepEqual(r.blockingActivities,[]);
 assert.equal(r.fulfillmentVerified,false);assert.equal(r.financialExecutionEnabled,false);
});
test('incomplete or ambiguous authentication patterns do not bypass review',async()=>{
 for(const rows of [
  authenticationRows.slice(0,2),
  [authenticationRows[1],authenticationRows[2]],
  [authenticationRows[0],authenticationRows[1],{...authenticationRows[2],status:'PENDING'}],
  [...authenticationRows,{...authenticationRows[1],transactionId:'AUTH4'}]
 ]){
  const r=await verifyPayment(c,input,mock(session,{...order,transactions:[...rows,capture]}));
  assert.equal(r.providerCaptureVerified,false);assert.equal(r.requiresReview,true);
 }
 await assert.rejects(verifyPayment(c,input,mock(session,{...order,transactions:[authenticationRows[0],authenticationRows[1],{...authenticationRows[2],transactionId:'AUTH2'},capture]})));
});
test('completed authentication cannot override financial blockers or refund checks',async()=>{
 for(const extra of [{...capture,transactionId:'TX2',status:'PENDING'},{...capture,transactionId:'TX2',operation:'authorize'},{...capture,transactionId:'TX2'}]){
  const r=await verifyPayment(c,input,mock(session,{...order,transactions:[...authenticationRows,capture,extra]}));
  assert.equal(r.providerCaptureVerified,false);
 }
 const pending=await verifyPayment(c,input,mock({...session,status:'PENDING'},{...order,transactions:[...authenticationRows,capture]}));
 assert.equal(pending.providerCaptureVerified,false);
 const refund={transactionId:'R1',operation:'partial_refund',status:'SUCCESS',amount:40,currency:'EGP'};
 const i={...input,refundTransactionId:'R1',refundAmount:'40.00'};
 const s={...session,status:'PARTIALLY_REFUNDED'},o={...order,status:'PARTIALLY_REFUNDED',totalRefundedAmount:40,transactions:[...authenticationRows,capture,refund]};
 assert.equal((await verifyRefund(c,i,mock(s,o))).providerRefundVerified,true);
 assert.equal((await verifyRefund(c,i,mock(s,{...o,totalRefundedAmount:41}))).providerRefundVerified,false);
});

const observedRefundSession={...session,status:'REFUNDED'};
const firstRefund={transactionId:'R1',operation:'refund',status:'SUCCESS',amount:10,currency:'EGP'};
const secondRefund={...firstRefund,transactionId:'R2',amount:90};
const observedRefundOrder={...order,totalRefundedAmount:100,transactions:[...authenticationRows,capture,firstRefund,secondRefund]};
test('fully refunded session with retained CAPTURED order status verifies both exact refund transactions',async()=>{
 for(const [refundTransactionId,refundAmount] of [['R1','10.00'],['R2','90.00']]){
  const r=await verifyRefund(c,{...input,refundTransactionId,refundAmount},mock(observedRefundSession,observedRefundOrder));
  assert.equal(r.providerRefundVerified,true);assert.equal(r.requiresReview,false);
  assert.equal(r.refundStatusPattern,'OBSERVED_FULL_REFUND_ORDER_CAPTURED');
  assert.equal(r.providerReportedRefunded,'100.00');assert.deepEqual(r.reviewReasons,[]);
  assert.equal(r.fulfillmentVerified,false);assert.equal(r.settlementVerified,false);assert.equal(r.financialExecutionEnabled,false);
 }
 assert.equal((await verifyPayment(c,input,mock(observedRefundSession,observedRefundOrder))).providerCaptureVerified,false);
});
test('retained CAPTURED status does not permit inconsistent, partial, or unresolved refund evidence',async()=>{
 const i={...input,refundTransactionId:'R1',refundAmount:'10.00'};
 for(const o of [
  {...observedRefundOrder,totalRefundedAmount:99},
  {...observedRefundOrder,transactions:[...authenticationRows,capture,firstRefund]},
  {...observedRefundOrder,transactions:[...authenticationRows,capture,firstRefund,{...secondRefund,status:'PENDING'}]},
  {...observedRefundOrder,transactions:[...observedRefundOrder.transactions,{...capture,transactionId:'TX2',status:'PENDING'}]},
  {...observedRefundOrder,transactions:[...authenticationRows,capture,{...firstRefund,amount:100}]},
  {...observedRefundOrder,status:'AUTHORIZED'}
 ]){
  const r=await verifyRefund(c,i,mock(observedRefundSession,o));assert.equal(r.providerRefundVerified,false);assert.equal(r.requiresReview,true);
 }
 assert.equal((await verifyRefund(c,i,mock({...session,status:'PARTIALLY_REFUNDED'},{...order,totalRefundedAmount:10,transactions:[capture,firstRefund]}))).providerRefundVerified,false);
 assert.equal((await verifyRefund(c,{...i,refundAmount:'11.00'},mock(observedRefundSession,observedRefundOrder))).providerRefundVerified,false);
 assert.equal((await verifyRefund(c,{...i,refundTransactionId:'UNKNOWN'},mock(observedRefundSession,observedRefundOrder))).providerRefundVerified,false);
 await assert.rejects(verifyRefund(c,i,mock(observedRefundSession,{...observedRefundOrder,transactions:[...observedRefundOrder.transactions,firstRefund]})));
});
