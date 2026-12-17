import test from 'node:test';
import assert from 'node:assert/strict';
import {describeWebhookCatalog,probeWebhookCatalog} from '../src/webhook-probe.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true};
test('webhook probe reveals known field types and public literals only',()=>{
 const r=describeWebhookCatalog({body:[{event:'pay',name:'private@example.com',type:'transaction',secret:'private',headers:{Authorization:'private'},label:{en:'private'},unknown:'private'}]});
 assert.equal(r.envelope,'body');assert.equal(r.recordCount,1);
 assert.deepEqual(r.samples[0].fields.event,{type:'string',publicLiteral:'pay'});
 assert.deepEqual(r.samples[0].fields.type,{type:'string',publicLiteral:'transaction'});
 assert.equal(r.samples[0].fields.name.type,'string');
 assert.equal(r.samples[0].fields.label.fields.en.type,'string');
 assert.equal(r.samples[0].unknownFieldCount,3);
 assert.ok(!JSON.stringify(r).includes('private'));assert.ok(!JSON.stringify(r).includes('Authorization'));
 assert.equal(describeWebhookCatalog([]).envelope,'root');
 assert.throws(()=>describeWebhookCatalog({body:[],data:[]}));
 assert.throws(()=>describeWebhookCatalog({body:Array(101).fill({})}));
});
test('webhook probe is fixed test GET, bounded and requires local read opt-in',async()=>{
 const r=await probeWebhookCatalog(c,async(url,o)=>{
  assert.equal(url,'https://test-api.kashier.io/v2/webhooks/events');assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,c.secretKey);
  return new Response(JSON.stringify({body:Array(13).fill({event:'pay'})}));
 });
 assert.equal(r.samples.length,12);assert.equal(r.samplesTruncated,true);assert.equal(r.financialExecutionEnabled,false);
 await assert.rejects(probeWebhookCatalog({...c,merchantReads:false},()=>assert.fail('no network')));
});
