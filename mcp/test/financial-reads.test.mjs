import test from 'node:test';
import assert from 'node:assert/strict';
import {readFinancialResource as read,financialTools} from '../src/financial-reads.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',financialReads:true};
const row={merchantId:c.merchantId,accountId:'ACC-1',id:'TRS-1',transferId:'TRS-1',_id:'abc',requestId:'ISR-1',type:'beneficiary',totalBalance:120,availableBalance:100,amount:10,status:'PENDING',credentials:{accountNumber:'private'},payoutMethod:{accountNumber:'private'},recipientName:'private',recipientNumber:'private'};
const mock=(path,body)=>async(url,opts)=>{assert.equal(url,'https://test-api.kashier.io'+path);assert.equal(opts.headers.Authorization,c.secretKey);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');return new Response(JSON.stringify(body));};
test('financial lists use documented paths and envelopes and minimize sensitive fields',async()=>{
 const cases=[
 ['getAccountInfo','/v2/account',{data:[row]}],
 ['listBalanceAccountsOverview','/v2/account/overview/accounts-list?page=1&limit=20',{data:[row]}],
 ['listTransfers','/v2/transfers?page=1&limit=20',{data:{transfers:[row]}}],
 ['listBeneficiaries','/v2/parties?page=1&limit=20&type=beneficiary',{body:{customers:[row]}}],
 ['listInstantSettlementRequests','/v3/payment/instant-settlements/instant-requests?page=1&limit=20',{data:[row]}]];
 for(const [op,path,body] of cases){const r=await read(c,op,{},mock(path,body));assert.equal(r.items.length,1);assert.equal(r.financialExecutionEnabled,false);assert.ok(!JSON.stringify(r).includes('private'));}
 assert.equal(financialTools.length,9);
});
test('financial detail reads verify identity and never expose recipient or account credentials',async()=>{
 const cases=[
 ['getBalanceAccountDetails','ACC-1','/v2/account/ACC-1',{data:row}],
 ['getTransferDetails','TRS-1','/v2/transfers/TRS-1',row],
 ['getBeneficiary','abc','/v2/parties/abc?type=beneficiary',{body:row}],
 ['getInstantSettlementRequest','ISR-1','/v3/payment/instant-settlements/instant-requests/ISR-1',{data:row}]];
 for(const [op,id,path,body] of cases){const r=await read(c,op,{id},mock(path,body));assert.equal(r.financialExecutionEnabled,false);assert.ok(!JSON.stringify(r).includes('private'));}
});
test('financial reads default deny and reject arbitrary operations or invalid input',async()=>{
 const never=()=>assert.fail('network forbidden');
 for(const patch of [{financialReads:false},{mode:'live'},{secretKey:'ksk_live_fake'},{merchantId:''}])await assert.rejects(read({...c,...patch},'getAccountInfo',{},never));
 await assert.rejects(read(c,'createTransfer',{},never));
 await assert.rejects(read(c,'getTransferDetails',{id:'../bad'},never));
 await assert.rejects(read(c,'getAccountInfo',{page:2},never));
});
test('financial reads fail closed for missing or mismatched merchant, ID and beneficiary type',async()=>{
 for(const merchantId of [undefined,'other'])await assert.rejects(read(c,'getAccountInfo',{},mock('/v2/account',{data:[{...row,merchantId}]})));
 await assert.rejects(read(c,'getTransferDetails',{id:'TRS-2'},mock('/v2/transfers/TRS-2',row)));
 await assert.rejects(read(c,'getBeneficiary',{id:'abc'},mock('/v2/parties/abc?type=beneficiary',{body:{...row,type:'customer'}})));
 await assert.rejects(read(c,'getAccountInfo',{},mock('/v2/account',{data:Array(21).fill(row)})));
});
