import test from 'node:test';
import assert from 'node:assert/strict';
import {SafeDiagnostic,safeDiagnostic} from '../src/diagnostics.mjs';
import {listMerchantResource} from '../src/merchant-resources.mjs';
import {calculatePaymentFee} from '../src/fee-quotes.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_private',merchantReads:true,financialReads:true};
const payment={amount:'100.00',interactionSource:'ECOMMERCE'};
const capture=async fn=>{try{await fn();}catch(e){return safeDiagnostic(e);}assert.fail('Expected error');};
test('HTTP diagnostics retain status but never raw body, headers or credentials',async()=>{
 for(const status of [400,401,403,404,500]){
   const d=await capture(()=>listMerchantResource(c,'products',{},async()=>new Response('ksk_test_private customer@example.com',{status})));
   assert.deepEqual(d,{code:'HTTP_ERROR',httpStatus:status});
 }
});
test('shape diagnostics reveal fixed types only and preserve strict contract checks',async()=>{
 const d=await capture(()=>listMerchantResource(c,'products',{},async()=>new Response(JSON.stringify({body:{products:[]},email:'private@example.com'}))));
 assert.equal(d.code,'RESPONSE_SHAPE');assert.equal(d.shape.body,'object');assert.equal(d.shape.data,'missing');assert.ok(!JSON.stringify(d).includes('private'));
 const f=await capture(()=>calculatePaymentFee(c,payment,async()=>new Response(JSON.stringify({data:{amount:100},secret:'private'}))));
 assert.equal(f.code,'FEE_CONTRACT_MISMATCH');assert.equal(f.shape.data,'object');assert.ok(!JSON.stringify(f).includes('private'));
});
test('identity failures and denied configuration remain fail closed',async()=>{
 const d=await capture(()=>listMerchantResource(c,'products',{},async()=>new Response(JSON.stringify({data:[{_id:'abc',merchantId:'other-secret'}]}))));
 assert.equal(d.code,'MERCHANT_MISMATCH');assert.ok(!JSON.stringify(d).includes('other-secret'));
 assert.deepEqual(await capture(()=>listMerchantResource({...c,merchantReads:false},'products',{},()=>assert.fail('no network'))),{code:'CONFIG_REQUIRED'});
});
test('network errors and malformed JSON do not leak exception or response content',async()=>{
 assert.deepEqual(await capture(()=>calculatePaymentFee(c,payment,async()=>{throw Error('ksk_test_private');})),{code:'NETWORK_ERROR'});
 assert.deepEqual(await capture(()=>calculatePaymentFee(c,payment,async()=>new Response('private not json'))),{code:'INVALID_JSON',httpStatus:200});
 assert.deepEqual(safeDiagnostic(new Error('private')),{code:'UNKNOWN_ERROR'});
 assert.deepEqual(safeDiagnostic(new SafeDiagnostic('RESPONSE_SHAPE',{shape:{root:'object',secret:'string',data:'private'}})),{code:'RESPONSE_SHAPE',shape:{root:'object'}});
});

test('diagnostic stages are allowlisted even after error object mutation',()=>{
 const e=new SafeDiagnostic('HTTP_ERROR',{status:404,stage:'WEBHOOK_DELIVERY_RECORDS_READ'});
 assert.deepEqual(safeDiagnostic(e),{code:'HTTP_ERROR',httpStatus:404,stage:'WEBHOOK_DELIVERY_RECORDS_READ'});
 e.stage='private URL or merchant';assert.deepEqual(safeDiagnostic(e),{code:'HTTP_ERROR',httpStatus:404});
 assert.deepEqual(safeDiagnostic(new SafeDiagnostic('HTTP_ERROR',{status:404,stage:'private'})),{code:'HTTP_ERROR',httpStatus:404});
});
