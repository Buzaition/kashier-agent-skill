import test from 'node:test';
import assert from 'node:assert/strict';
import {config,configurationStatus,createSandboxSession,getSandboxSession} from '../src/core.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',apiKey:'fake',returnUrl:'https://example.com/return',writes:true};
const payload={order:'mcp-test-123',amount:'10.00',currency:'EGP'};
test('configuration status omits credentials and makes no connectivity claim',()=>{
  const result=configurationStatus(c);
  assert.equal(result.networkVerified,false);
  assert.equal(result.productionEnabled,false);
  assert.ok(!JSON.stringify(result).includes('fake'));
  assert.equal(config({}).writes,false);
});
test('rejects writes by default and rejects live credentials',async()=>{
  let called=false;
  const f=async()=>{called=true;throw Error('unexpected')};
  for(const override of [{writes:false},{mode:'live'},{secretKey:'ksk_live_fake'},{returnUrl:'http://example.com'}])
    await assert.rejects(createSandboxSession({...c,...override},payload,f));
  assert.equal(called,false);
});
test('sandbox session uses fixed test origin, synthetic customer and no retries',async()=>{
  let calls=0;
  const f=async(url,opts)=>{
    calls++;
    assert.equal(url,'https://test-api.kashier.io/v3/payment/sessions');
    assert.equal(opts.redirect,'error');
    const b=JSON.parse(opts.body);
    assert.equal(b.customer.email,'mcp-test@example.com');
    assert.equal(b.merchantId,c.merchantId);
    assert.equal(opts.headers.Authorization,c.secretKey);
    return new Response(JSON.stringify({_id:'session-1',sessionUrl:'https://payments.kashier.io/session/session-1'}));
  };
  assert.equal((await createSandboxSession(c,payload,f)).id,'session-1');
  assert.equal(calls,1);
  await assert.rejects(createSandboxSession(c,{...payload,order:'real-order'},f));
  assert.equal(calls,1);
});
test('lookup returns only permitted fields and fails closed for merchant mismatch',async()=>{
  const f=async(url,opts)=>{
    assert.equal(url,'https://test-api.kashier.io/v3/payment/sessions/session-1/payment');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,c.secretKey);
    return new Response(JSON.stringify({message:'success',data:{sessionId:'session-1',merchantId:c.merchantId,status:'CREATED',customer:{email:'private@example.com'}}}));
  };
  assert.deepEqual(await getSandboxSession(c,'session-1',f),{sessionId:'session-1',status:'CREATED',mode:'test',fulfillmentVerified:false});
  await assert.rejects(getSandboxSession({...c,merchantId:'other'},'session-1',f));
  await assert.rejects(getSandboxSession(c,'../other',f));
  await assert.rejects(getSandboxSession({...c,secretKey:'ksk_live_fake'},'session-1',()=>assert.fail('network forbidden')));
});
