import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectLifecycle,prepareAbandon,additionalSessionContracts} from '../src/session-lifecycle.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true,writes:false};
const input={sessionId:'S1',merchantOrderId:'mcp-test-1',amount:'100.00',currency:'EGP'};
const row={_id:'S1',merchantId:c.merchantId,status:'OPENED',capturedAmount:0,refundedAmount:0,paymentParams:{order:input.merchantOrderId,amount:'100.00',currency:'EGP',customer:{email:'private'}},sessionUrl:'private'};
const mock=body=>async(url,opts)=>{assert.equal(url,'https://test-api.kashier.io/v3/payment/sessions/S1');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,c.secretKey);return new Response(JSON.stringify(body));};
test('lifecycle read supports root and data envelopes and omits private fields',async()=>{
 for(const body of [row,{data:row}]){
 const r=await inspectLifecycle(c,input,mock(body));assert.equal(r.openZeroCaptureObserved,true);assert.equal(r.terminalZeroCaptureObserved,false);assert.equal(r.financialExecutionEnabled,false);assert.ok(!JSON.stringify(r).includes('private'));
 }
});
test('lifecycle refuses mismatched identity, missing monetary evidence and ambiguous envelopes',async()=>{
 for(const body of [{...row,merchantId:'other'},{...row,_id:'other'},{...row,paymentParams:{...row.paymentParams,amount:99}},{...row,refundedAmount:undefined},{...row,capturedAmount:0,refundedAmount:1},{...row,data:row}]){
 await assert.rejects(inspectLifecycle(c,input,mock(body)));
 }
});
test('abandon preview uses only GET and only open synthetic zero capture sessions',async()=>{
 const r=await prepareAbandon(c,input,mock(row));assert.equal(r.requestPreview.method,'PATCH');assert.equal(r.executionEnabled,false);
 for(const status of ['PENDING','PAID','REFUNDED','EXPIRED','ABANDONED','AUTHORIZED']){
 const a=await prepareAbandon(c,input,mock({...row,status}));assert.equal(a.requestPreview,null);
 }
 const charged=await prepareAbandon(c,input,mock({...row,capturedAmount:100}));assert.equal(charged.requestPreview,null);
 const closed=await inspectLifecycle(c,input,mock({...row,status:'EXPIRED'}));assert.equal(closed.terminalZeroCaptureObserved,true);
});
test('lifecycle default denies and preview refuses non synthetic orders before network',async()=>{
 const never=()=>assert.fail('no network');
 for(const p of [{merchantReads:false},{mode:'live'},{secretKey:'ksk_live_fake'}])await assert.rejects(inspectLifecycle({...c,...p},input,never));
 await assert.rejects(prepareAbandon(c,{...input,merchantOrderId:'real-order'},never));
 await assert.rejects(inspectLifecycle(c,{...input,sessionId:'../S1'},never));
 await assert.rejects(prepareAbandon(c,{...input,execute:true},never));
 assert.equal(additionalSessionContracts().routes.length,2);assert.equal(additionalSessionContracts().executionEnabled,false);
});

test('lifecycle acceptance catalog records mixed sandbox outcomes without claiming full verification',()=>{
 const r=additionalSessionContracts();assert.equal(r.routes[0].acceptance,'partial_authenticated_record_observed');
 assert.equal(r.routes[0].observations.paidSession,'HTTP_400_CAUSE_UNKNOWN');assert.equal(r.routes[0].observations.paidHttp400,3);assert.equal(r.routes[0].observations.documentedPaymentMatched,4);assert.equal(r.providerVerified,false);
});
