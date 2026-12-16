import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMerchantWrite as p} from '../src/merchant-writes.mjs';
const name='mcp-test-demo', amount='10.50',currency='EGP';
test('link and page previews construct documented draft/unpublished contracts',()=>{
 const l=p({resource:'payment_link',action:'create',name,amount,currency});
 assert.equal(l.requestPreview.body.totalAmount,10.5);assert.equal(l.requestPreview.body.state,'draft');assert.equal(l.requestPreview.body.isSuspendedPayment,true);
 assert.equal(l.executionEnabled,false);
 const u=p({resource:'payment_link',action:'update',id:'PL-1',name,amount,currency});
 assert.equal(u.requestPreview.body.paymentLink.state,'draft');assert.equal(u.requestPreview.path,'/v2/payment-link/PL-1');
 const pg=p({resource:'payment_page',action:'create',name,amount,currency});
 assert.deepEqual(pg.requestPreview.body.paymentObject,{isFixed:true,amount:'10.50'});
 assert.equal(pg.requestPreview.body.isPublished,false);assert.equal(pg.requestPreview.body.type,'regular');
 const up=p({resource:'payment_page',action:'update',id:'abc',name,amount,currency});
 assert.equal(Object.hasOwn(up.requestPreview.body,'type'),false);
});
test('customer category and product contracts use only documented fields',()=>{
 for(const resource of ['customer','category'])for(const action of ['create','update']){
 const x=p({resource,action,name,...(action==='update'?{id:'abc'}:{})});
 assert.deepEqual(x.requestPreview.body,{name});
 }
 const product=p({resource:'product',action:'create',name,amount,currency});
 assert.deepEqual(product.requestPreview.body,{productName:name,unitPrice:10.5,currency,isVariant:false});
 assert.deepEqual(p({resource:'product',action:'update',id:'abc',name,amount}).requestPreview.body,{productName:name,unitPrice:10.5});
});
test('documented delete operations never include body or execute',()=>{
 for(const resource of ['payment_link','payment_page','customer','category']){
 const x=p({resource,action:'delete',id:'abc'});
 assert.equal(x.requestPreview.method,'DELETE');assert.equal(Object.hasOwn(x.requestPreview,'body'),false);assert.equal(x.executionEnabled,false);
 }
 assert.throws(()=>p({resource:'product',action:'delete',id:'abc'}));
});
test('rejects non-synthetic inputs, extraneous fields and invalid amounts',()=>{
 for(const patch of [{name:'Real Name'},{amount:'1e3'},{amount:'0'},{amount:'1.001'},{currency:'BTC'},{email:'private@example.com'},{id:'abc'}])
 assert.throws(()=>p({resource:'payment_link',action:'create',name,amount,currency,...patch}));
 assert.throws(()=>p({resource:'category',action:'delete',id:'../other'}));
});
