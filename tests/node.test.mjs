import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyWebhook,createSession} from '../examples/node/kashier.mjs';
const data={amount:1,channel:'online | e-commerce',currency:'EGP',kashierOrderId:'9ad06b17-755b-4e21-9774-aff3e2726ac9',merchantOrderId:1653481557813,method:'card',orderReference:'TEST-ORD-38855',status:'SUCCESS',transactionId:'TX-249893963',transactionResponseCode:'00'};
data.signatureKeys=Object.keys(data).reverse();
const signature='9610477b2255b2a8ef84fd89adfaa5f1305ff9c20324205851890f1ea03109f4';
test('official vector',()=>assert.equal(verifyWebhook({data},signature,'11111'),true));
test('tamper, wrong key, malformed, missing signed fields',()=>{
 assert.equal(verifyWebhook({data:{...data,amount:2}},signature,'11111'),false);
 assert.equal(verifyWebhook({data},signature,'wrong'),false);
 assert.equal(verifyWebhook({data},'bad','11111'),false);
 assert.equal(verifyWebhook({data:{...data,signatureKeys:['amount']}},signature,'11111'),false);
});
test('sandbox request and response',async()=>{
 const result=await createSession({mode:'test',secretKey:'fake',apiKey:'fake',merchantId:'MID-test',returnUrl:'https://example.com/return'},{amount:'100.00',currency:'EGP',order:'test-1',customer:{email:'test@example.com',reference:'test'}},async(url,options)=>{
 assert.equal(url,'https://test-api.kashier.io/v3/payment/sessions');
 assert.equal(options.headers.Authorization,'fake');
 assert.equal(JSON.parse(options.body).mode,undefined);
 return new Response(JSON.stringify({_id:'abc',sessionUrl:'https://payments.kashier.io/session/abc?mode=test'}));
 });
 assert.equal(result.id,'abc');
});
test('live blocked',async()=>assert.rejects(createSession({mode:'live',secretKey:'fake',apiKey:'fake',merchantId:'MID-test'},{}),/Live disabled/));

// Include dependency-free MCP core tests in the existing Node CI entrypoint.
import '../mcp/test/core.test.mjs';

import '../mcp/test/inventory.test.mjs';

import '../mcp/test/reads.test.mjs';

import '../mcp/test/order-operations.test.mjs';

import '../mcp/test/merchant-resources.test.mjs';

import '../mcp/test/merchant-writes.test.mjs';

import '../mcp/test/financial-reads.test.mjs';

import '../mcp/test/fee-quotes.test.mjs';

import '../mcp/test/diagnostics.test.mjs';

import '../mcp/test/read-acceptance.test.mjs';

import '../mcp/test/extended-reads.test.mjs';

import '../mcp/test/webhook-probe.test.mjs';

import '../mcp/test/reconciliation-reads.test.mjs';

import '../mcp/test/administration-reads.test.mjs';

import '../mcp/test/session-statistics.test.mjs';

import '../mcp/test/payment-verification.test.mjs';

import '../mcp/test/session-lifecycle.test.mjs';

import '../mcp/test/lifecycle-acceptance.test.mjs';

import '../mcp/test/api-error-guidance.test.mjs';

import '../mcp/test/webhook-intelligence.test.mjs';

import '../mcp/test/settlement-reporting.test.mjs';

import '../mcp/test/balance-reporting.test.mjs';

import '../mcp/test/webhook-reads.test.mjs';

import '../mcp/test/webhook-parent-probe.test.mjs';
