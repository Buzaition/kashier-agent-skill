import test from 'node:test';
import assert from 'node:assert/strict';
import {listMerchantResource,getMerchantResource} from '../src/merchant-resources.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake',merchantReads:true};
const row={_id:'abc',paymentLinkId:'PL-1',merchantId:c.merchantId,name:'Demo',emailAddress:'private@example.com',phoneNumber:'01000000000',customerId:'C-1',price:20,currency:'EGP',customFields:[{value:'private'}],timeLine:[{email:'private'}]};
const mock=(path,body)=>async(url,opts)=>{
  assert.equal(url,'https://test-api.kashier.io'+path);
  assert.equal(opts.headers.Authorization,c.secretKey);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
  return new Response(JSON.stringify(body));
};
const cases=[
 ['payment_links','/v2/payment-link',{data:[row]},{data:row},'PL-1'],
 ['payment_pages','/v2/paymentPage',{body:[row]},{body:row},'abc'],
 ['customers','/v2/customers',{body:{customers:[row],totalCustomers:1}},{body:row},'abc'],
 ['products','/v2/products',{data:[row]},{data:row},'abc'],
 ['categories','/v2/category',{data:[row]},{body:row},'abc']
];
test('all five resource lists use documented envelopes and bounded pagination',async()=>{
  for(const [kind,path,body] of cases){
    const r=await listMerchantResource(c,kind,{},mock(path+'?page=1&limit=20'+(kind==='categories'?'&sortBy=name':''),body));
    assert.equal(r.items.length,1);assert.equal(r.mode,'test');assert.ok(!JSON.stringify(r).includes('private'));
  }
});
test('all five detail reads verify exact identifiers and strip private fields',async()=>{
  for(const [kind,path,,detail,id] of cases){
    const r=await getMerchantResource(c,kind,id,mock(path+'/'+id,detail));
    assert.equal(r.item._id,'abc');assert.ok(!JSON.stringify(r).includes('private'));assert.ok(!JSON.stringify(r).includes('01000000000'));
    if(kind==='customers')assert.deepEqual(r.item,{_id:'abc',customerId:'C-1'});
  }
});
test('resource reads require local opt-in, test secret, fixed routes and valid ids',async()=>{
  const never=()=>assert.fail('network forbidden');
  for(const patch of [{merchantReads:false},{mode:'live'},{secretKey:'ksk_live_fake'},{merchantId:''}])
    await assert.rejects(listMerchantResource({...c,...patch},'products',{},never));
  await assert.rejects(listMerchantResource(c,'../orders',{},never));
  await assert.rejects(getMerchantResource(c,'products','../abc',never));
  await assert.rejects(listMerchantResource(c,'products',{page:0},never));
});
test('merchant and record mismatches fail closed including missing merchant',async()=>{
  for(const merchantId of [undefined,'other'])
    await assert.rejects(listMerchantResource(c,'products',{},mock('/v2/products?page=1&limit=20',{data:[{...row,merchantId}]})));
  await assert.rejects(getMerchantResource(c,'products','abc',mock('/v2/products/abc',{data:{...row,_id:'different'}})));
  await assert.rejects(listMerchantResource(c,'products',{},mock('/v2/products?page=1&limit=20',{data:Array(21).fill(row)})));
});

test('observed sandbox product body envelope is accepted without weakening merchant checks',async()=>{
 const path='/v2/products?page=1&limit=20';
 const empty=await listMerchantResource(c,'products',{},mock(path,{body:[],pagination:{total:0,page:1,limit:20}}));
 assert.deepEqual(empty.items,[]);
 assert.equal(empty.pagination.total,0);
 const nonempty=await listMerchantResource(c,'products',{},mock(path,{body:[row]}));
 assert.equal(nonempty.items[0]._id,'abc');
 assert.ok(!JSON.stringify(nonempty).includes('private'));
 for(const merchantId of [undefined,'other'])
   await assert.rejects(listMerchantResource(c,'products',{},mock(path,{body:[{...row,merchantId}]})));
 await assert.rejects(listMerchantResource(c,'products',{},mock(path,{body:[],data:[]})));
 await assert.rejects(listMerchantResource(c,'products',{},mock(path,{body:Array(21).fill(row)})));
 await assert.rejects(listMerchantResource(c,'categories',{},mock('/v2/category?page=1&limit=20&sortBy=name',{body:[]})));
});

test('category data.docs compatibility preserves bounded pagination and merchant identity',async()=>{
 const path='/v2/category?page=1&limit=20&sortBy=name';
 const envelope=docs=>({status:200,data:{docs,total:docs.length,limit:20,page:1,pages:1,hasPrevPage:false,hasNextPage:false,prevPage:null,nextPage:null,private:'secret'}});
 const empty=await listMerchantResource(c,'categories',{},mock(path,envelope([])));
 assert.deepEqual(empty.items,[]);
 assert.deepEqual(empty.pagination,{total:0,page:1,limit:20,pages:1,hasNextPage:false,hasPrevPage:false});
 const full=await listMerchantResource(c,'categories',{},mock(path,envelope([row])));
 assert.deepEqual(full.items,[{_id:'abc',name:'Demo'}]);
 assert.ok(!JSON.stringify(full).includes('private'));
 for(const merchantId of [undefined,'other'])await assert.rejects(listMerchantResource(c,'categories',{},mock(path,envelope([{...row,merchantId}]))));
 await assert.rejects(listMerchantResource(c,'categories',{},mock(path,envelope(Array(21).fill(row)))));
 await assert.rejects(listMerchantResource(c,'categories',{},mock(path,{data:{docs:{}}})));
 await assert.rejects(listMerchantResource(c,'categories',{},mock(path,{...envelope([]),body:[]})));
 await assert.rejects(listMerchantResource(c,'categories',{},mock(path,{...envelope([]),pagination:{}})));
});
