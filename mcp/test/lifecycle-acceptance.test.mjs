import test from 'node:test';
import assert from 'node:assert/strict';
import {runLifecycleAcceptance} from '../src/lifecycle-acceptance.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true};
test('lifecycle matrix reports safe matched records and bounded error indicators without raw data',async()=>{
 const calls=[];
 const f=async(url,opts)=>{
  assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,c.secretKey);assert.equal(opts.redirect,'error');calls.push(url);
  const path=new URL(url).pathname;
  if(path==='/v3/payment/sessions')return Response.json({data:[{_id:'S1',merchantId:c.merchantId,status:'PAID'},{_id:'S2',merchantId:c.merchantId,status:'REFUNDED'}]});
  const id=path.includes('/S1')?'S1':'S2',status=id==='S1'?'PAID':'REFUNDED';
  if(path.endsWith('/payment'))return Response.json({data:{sessionId:id,merchantId:c.merchantId,merchantOrderId:'ORDER-'+id,status,amount:10,currency:'EGP'}});
  if(id==='S1')return new Response('invalid session status private-token',{status:400});
  return Response.json({_id:id,merchantId:c.merchantId,status,capturedAmount:10,refundedAmount:10,paymentParams:{order:'ORDER-'+id,amount:10,currency:'EGP'}});
 };
 const r=await runLifecycleAcceptance(c,f);assert.equal(calls.length,5);
 assert.equal(r.results[0].diagnostic.httpStatus,400);assert.ok(r.results[0].errorTextIndicators.includes('invalidStatus'));
 assert.equal(r.results[1].lifecycle,'matched');assert.equal(r.results[1].statusMatches,true);
 for(const value of ['private-token','ORDER-S','ksk_test','S1','S2'])assert.ok(!JSON.stringify(r).includes(value));
 await assert.rejects(runLifecycleAcceptance({...c,merchantReads:false},()=>assert.fail('no network')));
});
