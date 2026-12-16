import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteTransferFee,calculatePaymentFee} from '../src/fee-quotes.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',financialReads:true};
const transfer={amount:'100.00',method:'wallet'};
const payment={amount:'100.00',interactionSource:'ECOMMERCE'};
test('transfer fee inquiry posts only the documented quote to the fixed test endpoint',async()=>{
 let calls=0;
 const result=await quoteTransferFee(c,transfer,async(url,opts)=>{
  calls++;assert.equal(url,'https://test-api.kashier.io/v2/transfers/fee-inquiry');assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,c.secretKey);
  assert.deepEqual(JSON.parse(opts.body),{transfers:[transfer]});
  return new Response(JSON.stringify({data:{amount:'100.00',processingFee:'3.42',totalAmountDue:'103.42',recipientNumber:'private'}}));
 });
 assert.equal(calls,1);assert.equal(result.quoteOnly,true);assert.equal(result.financialExecutionEnabled,false);assert.ok(!JSON.stringify(result).includes('private'));
});
test('payment fee inquiry uses documented GET query and minimized result',async()=>{
 const result=await calculatePaymentFee(c,payment,async(url,opts)=>{
  assert.equal(url,'https://test-api.kashier.io/v2/payment-fees/calculate?amount=100.00&interactionSource=ECOMMERCE');assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,c.secretKey);
  return new Response(JSON.stringify({amount:100,fees:5,totalAmount:105,currency:'EGP',interactionSource:'ECOMMERCE',private:'secret'}));
 });
 assert.equal(result.totalAmount,105);assert.equal(result.quoteOnly,true);assert.ok(!JSON.stringify(result).includes('secret'));
});
test('fee tools default deny and reject invalid amounts and extra mutation fields',async()=>{
 const never=()=>assert.fail('network forbidden');
 for(const patch of [{financialReads:false},{mode:'live'},{secretKey:'ksk_live_fake'}])await assert.rejects(quoteTransferFee({...c,...patch},transfer,never));
 for(const amount of ['0','-1','1e3','1.001'])await assert.rejects(calculatePaymentFee(c,{...payment,amount},never));
 await assert.rejects(quoteTransferFee(c,{...transfer,partyId:'B-1'},never));
});
test('fee quotes reject mismatched amounts and provider failures',async()=>{
 await assert.rejects(quoteTransferFee(c,transfer,async()=>new Response(JSON.stringify({data:{amount:'200.00',processingFee:'1.00',totalAmountDue:'201.00'}}))));
 await assert.rejects(calculatePaymentFee(c,payment,async()=>new Response('denied',{status:403})));
});

test('alternate fee observation reports only validated numeric fields without fee inference',async()=>{
 const {observePaymentFee}=await import('../src/fee-quotes.mjs');
 const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',financialReads:true};
 const input={amount:'100.00',interactionSource:'ECOMMERCE'};
 const fetcher=async(url,opts)=>{
  assert.equal(url,'https://test-api.kashier.io/v2/payment-fees/calculate?amount=100.00&interactionSource=ECOMMERCE');
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
  return new Response(JSON.stringify({amount:105,originalAmount:100,private:'secret'}));
 };
 const r=await observePaymentFee(c,input,fetcher);
 assert.equal(r.returnedAmount,105);assert.equal(r.returnedOriginalAmount,100);
 assert.equal(r.quoteVerified,false);assert.equal(r.semanticsVerified,false);
 assert.equal(Object.hasOwn(r,'fees'),false);assert.equal(Object.hasOwn(r,'currency'),false);
 assert.ok(!JSON.stringify(r).includes('secret'));
 await assert.rejects(observePaymentFee(c,input,async()=>new Response(JSON.stringify({amount:105,originalAmount:200}))));
 await assert.rejects(observePaymentFee({...c,financialReads:false},input,()=>assert.fail('no network')));
});
