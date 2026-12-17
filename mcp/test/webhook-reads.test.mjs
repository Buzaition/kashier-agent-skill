import test from 'node:test';
import assert from 'node:assert/strict';
import {readWebhookMetadata} from '../src/webhook-reads.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true,financialReads:true};
const web={_id:'W1',merchantId:c.merchantId,mode:'test',isActive:true,events:['pay','refund','private-event'],url:'https://private.example',headers:{secret:'private'},name:'private'};
const record={resourceType:'transaction',resourceId:'TX1',webhookId:'W1',eventType:'pay',mode:'test',status:'delivered',attempts:1,payload:{secret:'private'},url:'https://private.example',responses:[{status:200,body:'private'}]};
const mock=(routes,calls=[])=>async(url,opts)=>{assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,c.secretKey);assert.ok(url.startsWith('https://test-api.kashier.io/'));const path=url.slice('https://test-api.kashier.io'.length);calls.push(path);assert.ok(Object.hasOwn(routes,path),path);return Response.json(routes[path]);};
test('webhook list filters live mode, verifies merchant and omits endpoint secrets',async()=>{
 const r=await readWebhookMetadata(c,'listWebhooks',{},mock({'/v2/webhooks':[web,{...web,_id:'LIVE1',mode:'live'}]}));
 assert.deepEqual(r.items,[{webhookId:'W1',isActive:true,events:['pay','refund','OTHER']}]);
 for(const v of ['private','LIVE1','https:'])assert.ok(!JSON.stringify(r).includes(v));
 for(const rows of [[{...web,merchantId:'other'}],[{...web,mode:undefined}],[web,web],Array(101).fill(web)])await assert.rejects(readWebhookMetadata(c,'listWebhooks',{},mock({'/v2/webhooks':rows})));
});
test('transaction delivery records require owned parent and omit raw payloads and live records',async()=>{
 const path='/v2/webhooks/records/transaction/TX1',parent='/v2/aggregator/transactions/TX1';
 const routes={[parent]:{body:{transactionId:'TX1',merchantId:c.merchantId}},[path]:{success:true,body:[record,{...record,mode:'live',webhookId:'LIVE1'}]}};
 const r=await readWebhookMetadata(c,'getWebhookRecordsForTransaction',{resourceId:'TX1'},mock(routes));
 assert.deepEqual(r.items,[{webhookId:'W1',eventType:'pay',status:'delivered',attempts:1,responses:[{httpStatus:200}]}]);assert.equal(r.parentOwnershipVerified,true);assert.equal(r.deliverySignatureVerified,false);assert.ok(!JSON.stringify(r).includes('private'));
 const calls=[];await assert.rejects(readWebhookMetadata(c,'getWebhookRecordsForTransaction',{resourceId:'TX1'},mock({[parent]:{body:{transactionId:'TX1',merchantId:'other'}}},calls)));assert.deepEqual(calls,[parent]);
 for(const row of [{...record,resourceId:'TX2'},{...record,merchantId:'other'},{...record,mode:undefined},{...record,responses:[{status:'200'}]}])await assert.rejects(readWebhookMetadata(c,'getWebhookRecordsForTransaction',{resourceId:'TX1'},mock({...routes,[path]:{success:true,body:[row]}})));
});
test('transfer delivery records require financial opt-in and exact owned transfer',async()=>{
 const path='/v2/webhooks/records/transfer/T1',parent='/v2/transfers/T1';
 const row={...record,resourceType:'transfer',resourceId:'T1',eventType:'TRANSFERRED',webhookId:null};
 const r=await readWebhookMetadata(c,'getWebhookRecordsForTransfer',{resourceId:'T1'},mock({[parent]:{transferId:'T1',merchantId:c.merchantId},[path]:{success:true,body:[row]}}));
 assert.equal(r.items[0].eventType,'TRANSFERRED');assert.equal(r.items[0].webhookId,null);
 await assert.rejects(readWebhookMetadata({...c,financialReads:false},'getWebhookRecordsForTransfer',{resourceId:'T1'},()=>assert.fail('no network')));
 await assert.rejects(readWebhookMetadata(c,'getWebhookRecordsForTransfer',{resourceId:'T1'},mock({[parent]:{transferId:'T1',merchantId:c.merchantId,mode:'live'}})));
});
test('webhook metadata rejects mutations, arbitrary paths and live credentials before network',async()=>{
 const never=()=>assert.fail('no network');
 for(const p of [{mode:'live'},{merchantReads:false},{secretKey:'ksk_live_fake'}])await assert.rejects(readWebhookMetadata({...c,...p},'listWebhooks',{},never));
 for(const op of ['createWebhook','updateWebhook','resendWebhookRecord','testWebhook'])await assert.rejects(readWebhookMetadata(c,op,{},never));
 await assert.rejects(readWebhookMetadata(c,'listWebhooks',{mode:'live'},never));
 await assert.rejects(readWebhookMetadata(c,'getWebhookRecordsForTransaction',{resourceId:'../TX1'},never));
});

test('observed webhook body envelope preserves ownership checks and rejects ambiguity',async()=>{
 const read=body=>readWebhookMetadata(c,'listWebhooks',{},mock({'/v2/webhooks':body}));
 assert.deepEqual((await read({body:[web],success:true})).items,[{webhookId:'W1',isActive:true,events:['pay','refund','OTHER']}]);
 assert.deepEqual((await read({body:[]})).items,[]);
 for(const body of [{body:[web],data:[]},{body:[web],success:false},{body:[{...web,merchantId:undefined}]},{body:[{...web,merchantId:'other'}]}])await assert.rejects(read(body));
});

const txPath='/v2/aggregator/transactions/TX1',ordersPath='/v3/payment/orders?search=ORDER-1',recordsPath='/v2/webhooks/records/transaction/TX1';
const detail={transactionId:'TX1',merchantOrderId:'ORDER-1',order:{orderId:'O1'}};
const ownedOrder={merchantId:c.merchantId,merchantOrderId:'ORDER-1',orderId:'O1',transactions:[{transactionId:'TX1'}]};
const linkedRoutes=(v=detail,data=[ownedOrder])=>({[txPath]:{body:v},[ordersPath]:{status:'SUCCESS',data},[recordsPath]:{success:true,body:[record]}});
const linked=(routes,calls=[],config=c)=>readWebhookMetadata(config,'getWebhookRecordsForTransaction',{resourceId:'TX1'},mock(routes,calls));
test('missing transaction merchant is independently bound to exact owned order and unique transaction',async()=>{
 const calls=[],r=await linked(linkedRoutes(),calls);
 assert.deepEqual(calls,[txPath,ordersPath,recordsPath]);
 assert.equal(r.parentOwnershipVerified,true);assert.equal(r.parentOwnershipSource,'ORDER_TRANSACTION_MATCH');
 assert.equal(r.items.length,1);assert.equal(r.deliverySignatureVerified,false);
 assert.ok(!JSON.stringify(r).includes('private'));
});
test('order binding rejects missing or foreign merchant, duplicate orders, mismatched order ID and missing or duplicate transactions',async()=>{
 for(const data of [[],[{...ownedOrder,merchantId:undefined}],[{...ownedOrder,merchantId:'OTHER'}],[ownedOrder,ownedOrder],[{...ownedOrder,orderId:'O2'}],[{...ownedOrder,transactions:[]}],[{...ownedOrder,transactions:[{transactionId:'TX1'},{transactionId:'TX1'}]}],[{...ownedOrder,mode:'live'}],[{...ownedOrder,transactions:[{transactionId:'TX1',merchantId:'OTHER'}]}]]){
  const calls=[];await assert.rejects(linked(linkedRoutes(detail,data),calls));assert.deepEqual(calls,[txPath,ordersPath]);
 }
});
test('explicit mismatch never triggers alternate ownership path and order lookup requires financial opt-in',async()=>{
 for(const v of [{...detail,merchantId:'OTHER'},{...detail,merchantId:null},{...detail,mode:'live'},{...detail,order:{orderId:'O1',merchantId:'OTHER'}},{...detail,merchantPayformanceId:'OTHER'},{...detail,merchantOrderId:'../bad'}]){
  const calls=[];await assert.rejects(linked(linkedRoutes(v),calls));assert.deepEqual(calls,[txPath]);
 }
 const calls=[];await assert.rejects(linked(linkedRoutes(),calls,{...c,financialReads:false}));assert.deepEqual(calls,[txPath]);
});

test('webhook read failures distinguish request stages without retries or sensitive response data',async()=>{
 const stages=['TRANSACTION_DETAIL_READ','ORDER_OWNERSHIP_READ','WEBHOOK_DELIVERY_RECORDS_READ'];
 const paths=[txPath,ordersPath,recordsPath],routes=linkedRoutes();
 for(let i=0;i<paths.length;i++){
  const calls=[];
  const fetcher=async(url,opts)=>{
   const path=url.slice('https://test-api.kashier.io'.length);
   assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
   if(path===paths[i]){calls.push(path);return new Response('private provider response',{status:404});}
   return mock(routes,calls)(url,opts);
  };
  await assert.rejects(readWebhookMetadata(c,'getWebhookRecordsForTransaction',{resourceId:'TX1'},fetcher),error=>{
   assert.deepEqual(safeDiagnostic(error),{code:'HTTP_ERROR',httpStatus:404,stage:stages[i]});return true;
  });
  assert.deepEqual(calls,paths.slice(0,i+1));
 }
});
test('configuration and transfer network errors report their fixed stages',async()=>{
 for(const [operation,input,stage] of [['listWebhooks',{},'WEBHOOK_CONFIGURATION_READ'],['getWebhookRecordsForTransfer',{resourceId:'T1'},'TRANSFER_DETAIL_READ']]){
  let calls=0;
  await assert.rejects(readWebhookMetadata(c,operation,input,async()=>{calls++;throw Error('private credential');}),error=>{
   assert.deepEqual(safeDiagnostic(error),{code:'NETWORK_ERROR',stage});return true;
  });assert.equal(calls,1);
 }
});
