import test from 'node:test';
import assert from 'node:assert/strict';
import {listPaymentSessions,readPaymentLinkStatistics} from '../src/session-statistics.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true};
const mock=(path,body)=>async(url,o)=>{assert.equal(url,'https://test-api.kashier.io'+path);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,c.secretKey);return new Response(JSON.stringify(body));};
const session={_id:'S1',merchantId:c.merchantId,status:'CREATED',capturedAmount:0,sessionUrl:'private',paymentParams:{amount:'100.00',currency:'EGP',hash:'private',customer:{email:'private'}}};
test('session list minimizes observed envelope and verifies every record identity',async()=>{
 const r=await listPaymentSessions(c,mock('/v3/payment/sessions',{data:[session],pagination:{total:1,limit:20,page:1,pages:1}}));
 assert.deepEqual(r.items,[{sessionId:'S1',status:'CREATED',capturedAmount:0,amount:'100.00',currency:'EGP'}]);assert.equal(r.fulfillmentVerified,false);assert.ok(!JSON.stringify(r).includes('private'));
 for(const row of [{...session,merchantId:'other'},{...session,merchantId:undefined},{...session,sessionId:'different'}])await assert.rejects(listPaymentSessions(c,mock('/v3/payment/sessions',{data:[row]})));
 await assert.rejects(listPaymentSessions(c,mock('/v3/payment/sessions',{data:Array(21).fill(session)})));
});
test('statistics returns only observed numeric field without assuming currency',async()=>{
 const r=await readPaymentLinkStatistics(c,mock('/v2/payment-link/statistics',{statistics:{totalPaidAmount:100,unknown:'private'}}));
 assert.deepEqual(r.statistics,{totalPaidAmount:100});assert.equal(r.partial,true);assert.equal(r.omittedFieldCount,1);assert.equal(r.currencyVerified,false);assert.ok(!JSON.stringify(r).includes('private'));
 await assert.rejects(readPaymentLinkStatistics(c,mock('/v2/payment-link/statistics',{statistics:{totalPaidAmount:'100'}})));
});
test('session and statistics reads require local opt-in and test credentials',async()=>{
 const never=()=>assert.fail('no network');
 for(const patch of [{merchantReads:false},{mode:'live'},{secretKey:'ksk_live_fake'}]){await assert.rejects(listPaymentSessions({...c,...patch},never));await assert.rejects(readPaymentLinkStatistics({...c,...patch},never));}
});

test('observed six numeric statistics fields preserve counts and omit unidentified fields',async()=>{
 const statistics={totalPaidAmount:0,totalPaymentLinks:5,paidCount:2,unpaidCount:1,expiredCount:1,cancelledCount:1};
 const r=await readPaymentLinkStatistics(c,mock('/v2/payment-link/statistics',{statistics:{...statistics,unknownOne:'private',unknownTwo:1}}));
 assert.deepEqual(r.statistics,statistics);assert.equal(r.omittedFieldCount,2);assert.equal(r.partial,true);
 assert.equal(r.currencyVerified,false);assert.ok(!JSON.stringify(r).includes('private'));
 for(const invalid of [-1,0.5,'2',null])await assert.rejects(readPaymentLinkStatistics(c,mock('/v2/payment-link/statistics',{statistics:{...statistics,paidCount:invalid}})));
});
