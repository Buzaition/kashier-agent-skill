import test from 'node:test';
import assert from 'node:assert/strict';
import {readAdministration,administrationTools} from '../src/administration-reads.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true};
const mock=routes=>async(url,o)=>{
 const u=new URL(url);assert.equal(u.origin,'https://test-api.kashier.io');assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,c.secretKey);
 const k=u.pathname+u.search;assert.ok(Object.hasOwn(routes,k),k);return new Response(JSON.stringify(routes[k]));
};
const b={_id:'B1',merchantId:c.merchantId,currency:'EGP',itemsCount:1,createdByUserId:'private',items:[{name:'private'}]};
test('billing batch reads check currency and ownership and omit private items',async()=>{
 const r=await readAdministration(c,'listBatches',{currency:'EGP'},mock({'/v2/batch?page=1&limit=20&currency=EGP':{data:[b],total:1}}));
 assert.equal(r.items[0]._id,'B1');assert.ok(!JSON.stringify(r).includes('private'));
 const d=await readAdministration(c,'getBatch',{id:'B1'},mock({'/v2/batch/B1':{data:b}}));assert.equal(d.item.itemsCount,1);assert.ok(!JSON.stringify(d).includes('private'));
 const i=await readAdministration(c,'getBatchItem',{id:'I1',batchId:'B1'},mock({'/v2/batch/B1':{data:b},'/v2/batch-item/I1':{_id:'I1',batchId:'B1',amount:100,name:'private'}}));
 assert.equal(i.item.amount,100);assert.ok(!JSON.stringify(i).includes('private'));
 await assert.rejects(readAdministration(c,'getBatchItem',{id:'I1',batchId:'B1'},mock({'/v2/batch/B1':{data:b},'/v2/batch-item/I1':{_id:'I1',batchId:'other'}})));
});
test('terminal reads filter configured merchant and test mode and omit hardware details',async()=>{
 const t={_id:'T1',terminalId:'T2',merchantPayformanceId:c.merchantId,mode:'test',status:'active',serialNo:'private',address:'private'};
 const r=await readAdministration(c,'listPosTerminals',{},mock({'/v2/terminals?page=1&limit=20&mode=test&merchantPayformanceId=MID-test':{terminals:[t]}}));assert.equal(r.items.length,1);assert.ok(!JSON.stringify(r).includes('private'));
 const d=await readAdministration(c,'getTerminal',{id:'T2'},mock({'/v2/terminals/T2':t}));assert.equal(d.item._id,'T1');
 await assert.rejects(readAdministration(c,'getTerminal',{id:'T2'},mock({'/v2/terminals/T2':{...t,mode:'live'}})));
});
test('link history and product timeline verify parent and remove actor and changed values',async()=>{
 const e=await readAdministration(c,'getPaymentLinkEvents',{id:'PL1'},mock({'/v2/payment-link/PL1':{data:{paymentLinkId:'PL1',merchantId:c.merchantId}},'/v2/payment-link/PL1/events?page=1&limit=20':{records:[{event:'CREATED',metadata:{timestamp:'2026-12-16',email:'private'},userInfo:{name:'private'}}]}}));
 assert.deepEqual(e.items,[{event:'CREATED',timestamp:'2026-12-16'}]);
 const t=await readAdministration(c,'getProductTimeline',{id:'P1'},mock({'/v2/products/P1':{data:{_id:'P1',merchantId:c.merchantId}},'/v2/products/P1/timeline':{data:{productId:'P1',timeline:[{_id:'A1',action:'created',changedBy:'private',changedFields:{name:'private'}}]}}}));
 assert.deepEqual(t.items,[{_id:'A1',action:'created'}]);
});
test('administration reads deny writes, invalid inputs and wrong ownership',async()=>{
 const never=()=>assert.fail('no network');
 assert.equal(administrationTools.length,7);
 await assert.rejects(readAdministration({...c,merchantReads:false},'listPosTerminals',{},never));
 await assert.rejects(readAdministration(c,'getBatch',{id:'../B1'},never));
 await assert.rejects(readAdministration(c,'createBatch',{},never));
 await assert.rejects(readAdministration(c,'getBatch',{id:'B1'},mock({'/v2/batch/B1':{data:{...b,merchantId:'other'}}})));
 await assert.rejects(readAdministration(c,'listBatches',{currency:'EGP'},mock({'/v2/batch?page=1&limit=20&currency=EGP':{data:Array(21).fill(b)}})));
});

test('terminal data envelope compatibility retains tenant and mode checks',async()=>{
 const path='/v2/terminals?page=1&limit=20&mode=test&merchantPayformanceId=MID-test';
 const t={_id:'T1',terminalId:'T2',merchantPayformanceId:c.merchantId,mode:'test',status:'active',serialNo:'private'};
 const call=body=>readAdministration(c,'listPosTerminals',{},mock({[path]:body}));
 const r=await call({data:[],pagination:{total:0,page:1,limit:20,pages:0}});assert.deepEqual(r.items,[]);assert.equal(r.pagination.total,0);
 const d=await call({data:[t]});assert.equal(d.items[0]._id,'T1');assert.ok(!JSON.stringify(d).includes('private'));
 for(const body of [{data:[],terminals:[]},{data:{}},{data:[{...t,mode:'live'}]},{data:[{...t,merchantPayformanceId:'other'}]},{data:[{...t,merchantPayformanceId:undefined}]},{data:Array(21).fill(t)}])await assert.rejects(call(body));
});
