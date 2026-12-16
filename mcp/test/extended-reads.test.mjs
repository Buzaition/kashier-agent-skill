import test from 'node:test';
import assert from 'node:assert/strict';
import {readExtended,extendedTools} from '../src/extended-reads.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true,financialReads:true};
const mock=(path,body,auth=true)=>async(url,o)=>{
 assert.equal(url,'https://test-api.kashier.io'+path);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');
 assert.equal(o.headers.Authorization,auth?c.secretKey:undefined);
 return new Response(JSON.stringify(body));
};
test('installment reads use configured merchant and no secret, omit BIN data and URLs',async()=>{
 const bank=await readExtended(c,'getInstallmentBanks',{amount:'100.00'},mock('/merchant/installments/banks/plans?mid=MID-test&amount=100.00',{response:{banks:[{banknSystemID:'FI-1',bankNameEn:'Bank',binRanges:['private'],logoUrl:'private'}],allowValu:true}},false));
 assert.deepEqual(bank.items,[{banknSystemID:'FI-1',bankNameEn:'Bank'}]);
 const plan={ 'Bank system ID':'FI-1',plans:[{Duration:3,'Installment amount per month':'35.00','Supported BINs':['private']}]};
 const p=await readExtended(c,'getInstallmentPlans',{amount:'100.00',currency:'EGP',fiId:'FI-1'},mock('/merchant/installments/plans?mid=MID-test&amount=100.00&currency=EGP&fiId=FI-1',{response:{bankPlans:[plan]}},false));
 assert.equal(p.items[0].plans[0].Duration,3);assert.equal(p.quoteVerified,false);assert.ok(!JSON.stringify(p).includes('private'));
});
test('webhook catalog and discount reads return only allowlisted fields',async()=>{
 const e=await readExtended(c,'listWebhookEvents',{},mock('/v2/webhooks/events',[{value:'pay',label:'Payment',resource:'transaction',headers:'private'}]));
 assert.deepEqual(e.items,[{value:'pay',label:'Payment',resource:'transaction'}]);
 const d=await readExtended(c,'listDiscountNames',{},mock('/v2/discounts',{data:[{id:'D1',discountName:'Test',active:true,secret:'private'}]}));
 assert.equal(d.merchantIdentityVerified,false);assert.ok(!JSON.stringify(d).includes('private'));
});
test('payout schedulers, batches and transfer lookup require exact merchant and identifiers',async()=>{
 const scheduler={schedulerId:'S1',merchantId:c.merchantId,amount:100,recipientNumber:'private'};
 const batch={batchId:'B1',merchantId:c.merchantId,totalCount:5,batchName:'private'};
 const transfer={transferId:'T1',merchantTransferId:'M1',merchantId:c.merchantId,status:'PENDING',recipientName:'private'};
 const cases=[
 ['listPayoutSchedulers',{},'/v2/transfers/schedulers?page=1&limit=20',{data:{schedulers:[scheduler]}}],
 ['getPayoutScheduler',{id:'S1'},'/v2/transfers/schedulers/S1',{data:scheduler}],
 ['listTransferBatches',{},'/v2/transfers/batch?page=1&limit=20',{data:{batches:[batch]}}],
 ['getTransferByMerchantTransferId',{id:'M1'},'/v2/transfers/merchant-transfer-id/M1',transfer]];
 for(const [op,input,path,body] of cases){const r=await readExtended(c,op,input,mock(path,body));assert.equal(r.financialExecutionEnabled,false);assert.ok(!JSON.stringify(r).includes('private'));}
 await assert.rejects(readExtended(c,'getPayoutScheduler',{id:'S1'},mock('/v2/transfers/schedulers/S1',{data:{...scheduler,merchantId:'other'}})));
 await assert.rejects(readExtended(c,'getPayoutScheduler',{id:'S2'},mock('/v2/transfers/schedulers/S2',{data:scheduler})));
 await assert.rejects(readExtended(c,'listTransferBatches',{},mock('/v2/transfers/batch?page=1&limit=20',{data:{batches:Array(21).fill(batch)}})));
});
test('extended operations default deny and reject arbitrary input before network',async()=>{
 const never=()=>assert.fail('no network');
 assert.equal(extendedTools.length,8);
 await assert.rejects(readExtended({...c,merchantReads:false},'listWebhookEvents',{},never));
 await assert.rejects(readExtended({...c,financialReads:false},'listPayoutSchedulers',{},never));
 await assert.rejects(readExtended({...c,mode:'live'},'getInstallmentBanks',{amount:'100'},never));
 await assert.rejects(readExtended(c,'getInstallmentBanks',{amount:'100',mid:'other'},never));
 await assert.rejects(readExtended(c,'getPayoutScheduler',{id:'../other'},never));
 await assert.rejects(readExtended(c,'createTransfer',{},never));
});

test('webhook event catalog accepts observed body envelope and rejects ambiguous or invalid records',async()=>{
 const path='/v2/webhooks/events';
 const e={value:'pay',label:'Payment',resource:'transaction',headers:{authorization:'private'}};
 const r=await readExtended(c,'listWebhookEvents',{},mock(path,{body:[e]}));
 assert.deepEqual(r.items,[{value:'pay',label:'Payment',resource:'transaction'}]);
 assert.ok(!JSON.stringify(r).includes('private'));
 for(const body of [{body:[],data:[]},{body:{}},{body:[{...e,resource:'https://example.com'}]},{body:[{...e,label:123}]},{body:Array(101).fill(e)}])
   await assert.rejects(readExtended(c,'listWebhookEvents',{},mock(path,body)));
});
test('installment 404 is surfaced without retry or production fallback',async()=>{
 let calls=0;
 await assert.rejects(readExtended(c,'getInstallmentBanks',{amount:'1000.00'},async(url,o)=>{
  calls++;assert.equal(url,'https://test-api.kashier.io/merchant/installments/banks/plans?mid=MID-test&amount=1000.00');
  assert.equal(o.headers.Authorization,undefined);assert.equal(o.redirect,'error');
  return new Response('not found',{status:404});
 }),e=>e.code==='HTTP_ERROR'&&e.status===404);
 assert.equal(calls,1);
});

test('catalog tolerates new event and resource identifiers without assigning financial semantics',async()=>{
 const path='/v2/webhooks/events';
 const entries=[{value:'pay',label:'Payment',resource:'transaction'},{value:'IN TRANSIT',label:'In transit',resource:'transfer'},{value:'future.event',label:'New event',resource:'future resource'}];
 const r=await readExtended(c,'listWebhookEvents',{},mock(path,{body:entries}));
 assert.deepEqual(r.items,entries);
 assert.equal(r.financialExecutionEnabled,false);
 for(const patch of [{value:'pay\nrefund'},{resource:'<script>'},{value:'a'.repeat(129)},{label:''},{label:'bad\nlabel'},{resource:123},{value:' pay'}])
   await assert.rejects(readExtended(c,'listWebhookEvents',{},mock(path,{body:[{...entries[0],...patch}]})));
});
