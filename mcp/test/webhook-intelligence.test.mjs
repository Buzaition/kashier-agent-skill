import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyPaymentSignature,verifySandboxWebhook,webhookSelfTest} from '../src/webhook-intelligence.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',apiKey:'synthetic-key'};
const data={amount:'10.01',currency:'EGP',merchantOrderId:'mcp-test-1',kashierOrderId:'O1',transactionId:'TX1',status:'SUCCESS',channel:"a !'()*",merchantId:c.merchantId};
const keys=Object.keys(data).reverse();
const canonical='amount=10.01&channel=a%20%21%27%28%29%2A&currency=EGP&kashierOrderId=O1&merchantId=MID-test&merchantOrderId=mcp-test-1&status=SUCCESS&transactionId=TX1';
const signature=createHmac('sha256',c.apiKey).update(canonical).digest('hex');
const input={signedData:data,signatureKeys:keys,signature};
test('webhook public documentation vector and negative controls pass',()=>assert.equal(webhookSelfTest().passed,true));
test('strict RFC3986 signature checks configured test key and signed merchant without authorizing fulfillment',()=>{
 const r=verifySandboxWebhook(c,input);assert.equal(r.signatureValid,true);assert.equal(r.merchantIdentityVerified,true);
 for(const k of ['eventTypeVerified','providerTransactionVerified','replayProtectionVerified','fulfillmentVerified','financialExecutionEnabled','settlementVerified'])assert.equal(r[k],false);
 assert.ok(!JSON.stringify(r).includes(c.apiKey));assert.ok(!JSON.stringify(r).includes(signature));assert.ok(!JSON.stringify(r).includes('mcp-test-1'));
 const wrong=verifySandboxWebhook({...c,merchantId:'OTHER'},input);assert.equal(wrong.signatureValid,true);assert.equal(wrong.merchantMismatch,true);assert.equal(wrong.merchantIdentityVerified,false);
});
test('webhook tampering, unknown fields, unsigned data, malformed scalars and duplicate keys fail closed',()=>{
 for(const d of [{...data,amount:'10.02'},{...data,status:'FAILURE'},{...data,card:'private'},{...data,amount:true},{...data,amount:'1.001'},{...data,channel:{secret:'x'}}])assert.equal(verifyPaymentSignature(d,keys,signature,c.apiKey),false);
 assert.equal(verifyPaymentSignature(data,[...keys,keys[0]],signature,c.apiKey),false);
 assert.equal(verifyPaymentSignature(data,keys.filter(k=>k!=='kashierOrderId'),signature,c.apiKey),false);
 assert.equal(verifyPaymentSignature(data,keys,signature+'\n',c.apiKey),false);
});
test('unsigned merchant does not establish tenant identity and live or malformed configuration is refused',()=>{
 const {merchantId,...d}=data,k=Object.keys(d);
 const sig=createHmac('sha256',c.apiKey).update(canonical.replace('&merchantId=MID-test','')).digest('hex');
 const r=verifySandboxWebhook(c,{signedData:d,signatureKeys:k,signature:sig});
 assert.equal(r.signatureValid,true);assert.equal(r.merchantIdentityVerified,false);
 for(const patch of [{mode:'live'},{secretKey:'ksk_live_fake'},{apiKey:undefined},{apiKey:'ksk_test_wrong'}])assert.throws(()=>verifySandboxWebhook({...c,...patch},input));
 assert.throws(()=>verifySandboxWebhook(c,{...input,event:'pay'}));
});
