import test from 'node:test';
import assert from 'node:assert/strict';
import {probeWebhookParent} from '../src/webhook-parent-probe.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true};
test('parent probe reveals fixed field types and comparisons without raw values or ownership claims',async()=>{
 const r=await probeWebhookParent(c,'TX1',async(url,opts)=>{
  assert.equal(url,'https://test-api.kashier.io/v2/aggregator/transactions/TX1');assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,c.secretKey);assert.equal(opts.redirect,'error');
  return Response.json({body:{transactionId:'TX1',merchantPayformanceId:'MID-test',merchant:{merchantId:'other-private'},sourceOfFunds:{token:'secret'}}});
 });
 assert.equal(r.observations.body.fields.merchantId,'missing');
 assert.equal(r.observations.body.merchantPayformanceIdComparison,'MATCH');
 assert.equal(r.observations.body.transactionIdComparison,'MATCH');
 assert.equal(r.observations.bodyMerchant.merchantIdComparison,'MISMATCH');
 assert.equal(r.ownershipVerified,false);
 for(const v of ['MID-test','TX1','other-private','ksk_test_fake','secret'])assert.ok(!JSON.stringify(r).includes(v));
 await assert.rejects(probeWebhookParent({...c,merchantReads:false},'TX1',()=>assert.fail('no network')));
 await assert.rejects(probeWebhookParent(c,'../TX1',()=>assert.fail('no network')));
});
