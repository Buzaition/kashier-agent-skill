import test from 'node:test';
import assert from 'node:assert/strict';
import {feeObservation,runReadAcceptance} from '../src/read-acceptance.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true,financialReads:true};
test('fee observations expose numeric fields only and never imply verified fee semantics',()=>{
 assert.deepEqual(feeObservation({amount:105,originalAmount:100,secret:'private'},100),{requestedAmount:100,returnedAmount:105,returnedOriginalAmount:100,semanticsVerified:false});
 assert.equal(feeObservation({amount:'105',originalAmount:Infinity},100).returnedAmount,null);
 assert.equal(feeObservation({amount:'105',originalAmount:Infinity},100).returnedOriginalAmount,null);
});
test('acceptance runner only makes fixed test GET requests and reports counts without records',async()=>{
 const seen=[];
 const r=await runReadAcceptance(c,async(url,opts)=>{
   assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,c.secretKey);
   const u=new URL(url);assert.equal(u.origin,'https://test-api.kashier.io');seen.push(u.pathname);
   if(u.pathname==='/v2/payment-fees/calculate')return new Response(JSON.stringify({amount:Number(u.searchParams.get('amount')),originalAmount:Number(u.searchParams.get('amount')),secret:'private'}));
   if(u.pathname==='/v2/paymentPage')return new Response('denied',{status:403});
   if(u.pathname==='/v2/customers')return new Response(JSON.stringify({body:{customers:[]}}));
   return new Response(JSON.stringify({data:[{_id:'abc',paymentLinkId:'PL-1',merchantId:c.merchantId,name:'private'}]}));
 });
 assert.equal(seen.length,7);
 assert.equal(r.results.filter(x=>x.ok).length,4);
 assert.equal(r.results[1].httpStatus,403);
 assert.equal(r.feeObservations.length,2);
 assert.ok(!JSON.stringify(r).includes('private'));assert.equal(r.financialExecutionEnabled,false);
});
test('acceptance runner rejects missing opt-in before network',async()=>{
 await assert.rejects(runReadAcceptance({...c,financialReads:false},()=>assert.fail('no network')));
});
