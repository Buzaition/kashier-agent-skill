import test from 'node:test';
import assert from 'node:assert/strict';
import {listConstants,lookupSandboxOrder,listSandboxTransactions} from '../src/reads.mjs';
const c={mode:'test',merchantId:'MID-test',secretKey:'ksk_test_fake'};
const order='mcp-test-abc';
const mock=(path,value,secret)=>async(url,opts)=>{
  assert.equal(url,'https://test-api.kashier.io'+path);
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
  assert.equal(opts.headers.Authorization,secret);
  return new Response(JSON.stringify(value));
};
test('public reference endpoints use fixed host and never send keys',async()=>{
  const cases=[
    ['banks','banks',{bankNames:[{en:'Bank',ar:'بنك',Abbreviation:'B',private:'x'}],banks:[{private:'x'}]},{en:'Bank',ar:'بنك',Abbreviation:'B'}],
    ['cities','cities',[{city_name_en:'Cairo',value:'EG-C',private:'x'}],{city_name_en:'Cairo',value:'EG-C'}],
    ['countries','countries',[{name:'Egypt',phone:'+20',flag:'base64'}],{name:'Egypt',phone:'+20'}],
    ['industries','industries',[{en:'Government',sectors:[{en:'Ministry',private:'x'}]}],{en:'Government',sectors:[{en:'Ministry'}],sectorsTruncated:false}],
    ['methods','payment-method-definition',{card:[{private:'x'}]},{method:'card'}]
  ];
  for(const [kind,path,data,expected] of cases)assert.deepEqual((await listConstants(kind,{},mock('/v2/constants/'+path,data))).items,[expected]);
});
test('reference filtering and paging reject unknown endpoints',async()=>{
  const f=mock('/v2/constants/countries',Array.from({length:30},(_,i)=>({name:'Country '+i})));
  assert.equal((await listConstants('countries',{page:2},f)).items.length,5);
  assert.equal((await listConstants('countries',{query:'Country 29'},f)).total,1);
  await assert.rejects(listConstants('../orders',{},()=>assert.fail('network forbidden')));
  await assert.rejects(listConstants('countries',{page:0},()=>assert.fail('network forbidden')));
});
test('order read exact matches only, no raw payment data or fulfillment claim',async()=>{
  const f=mock('/v3/payment/orders?search='+order+'&page=1&limit=20',{status:'SUCCESS',data:[
    {merchantOrderId:order,merchantId:c.merchantId,status:'CAPTURED',customer:{email:'private'},transactions:[{status:'SUCCESS',operation:'pay',sourceOfFunds:{cardDataToken:'secret'}}]},
    {merchantOrderId:order+'-other',status:'CAPTURED'}]},c.secretKey);
  const result=await lookupSandboxOrder(c,order,{},f);
  assert.equal(result.items.length,1);assert.equal(result.fulfillmentVerified,false);
  assert.deepEqual(result.items[0].transactions,[{status:'SUCCESS',operation:'pay'}]);
  assert.ok(!JSON.stringify(result).includes('private'));assert.ok(!JSON.stringify(result).includes('secret'));
  await assert.rejects(lookupSandboxOrder(c,'real-order',{},()=>assert.fail('network forbidden')));
});
test('transactions require exact order, merchant match and sandbox credentials',async()=>{
  const row={merchantOrderId:order,merchantId:c.merchantId,status:'Approved',transactionId:'TX-test',sourceOfFunds:{cardDataToken:'secret'}};
  const path='/v2/aggregator/transactions?search='+order+'&page=1&limit=20';
  const result=await listSandboxTransactions(c,order,{},mock(path,{body:[row,{...row,merchantOrderId:order+'-other'}]},c.secretKey));
  assert.deepEqual(result.items,[{merchantOrderId:order,transactionId:'TX-test',status:'Approved'}]);
  await assert.rejects(listSandboxTransactions(c,order,{},mock(path,{body:[{...row,merchantId:'other'}]},c.secretKey)));
  await assert.rejects(listSandboxTransactions({...c,secretKey:'ksk_live_fake'},order,{},()=>assert.fail('network forbidden')));
});

test('order lookup rejects missing merchant identity',async()=>{
 await assert.rejects(lookupSandboxOrder(c,order,{},mock('/v3/payment/orders?search='+order+'&page=1&limit=20',{status:'SUCCESS',data:[{merchantOrderId:order,transactions:[]}]},c.secretKey)));
});
