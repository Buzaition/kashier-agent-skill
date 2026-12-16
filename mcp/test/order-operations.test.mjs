import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareOrderOperation} from '../src/order-operations.mjs';
const base={orderId:'order-1',merchantOrderId:'mcp-test-1'};
test('offline refund uses explicit decimal and documented common FEP route',()=>{
  const p=prepareOrderOperation({...base,operation:'REFUND',amount:'10.25',currency:'EGP',reason:'Synthetic test'});
  assert.equal(p.executionEnabled,false);assert.equal(p.providerVerified,false);
  assert.deepEqual(p.requestPreview.body,{apiOperation:'REFUND',transaction:{amount:10.25},reason:'Synthetic test'});
  assert.equal(p.requestPreview.origin,'https://test-fep.kashier.io');assert.equal(p.requestPreview.path,'/v3/orders/order-1');
  assert.equal(p.documentedAlias.originConfirmed,false);
});
test('capture and void previews require positive explicit amounts and void target',()=>{
  assert.deepEqual(prepareOrderOperation({...base,operation:'CAPTURE',amount:'0.01',currency:'EGP'}).requestPreview.body,{apiOperation:'CAPTURE',transaction:{amount:0.01}});
  assert.deepEqual(prepareOrderOperation({...base,operation:'VOID',amount:'3',currency:'EGP',targetTransactionId:'TX-1'}).requestPreview.body,{apiOperation:'VOID',transaction:{amount:3,targetTransactionId:'TX-1'}});
  assert.throws(()=>prepareOrderOperation({...base,operation:'VOID',amount:'3',currency:'EGP'}));
  for(const amount of ['0','-1','1e2','1.001','NaN'])assert.throws(()=>prepareOrderOperation({...base,operation:'CAPTURE',amount,currency:'EGP'}));
});
test('reversal has no invented amount or confirmed server',()=>{
  const p=prepareOrderOperation({...base,operation:'REVERSAL'});
  assert.deepEqual(p.requestPreview.body,{apiOperation:'REVERSAL'});
  assert.equal(p.requestPreview.origin,null);assert.equal(p.executionEnabled,false);
  assert.throws(()=>prepareOrderOperation({...base,operation:'REVERSAL',amount:'5'}));
});
test('operation previews reject invalid order identity and unsupported operation',()=>{
  for(const patch of [{orderId:'../other'},{merchantOrderId:'live-order'},{operation:'PAYOUT'},{currency:undefined},{reason:'x',operation:'CAPTURE'}])
    assert.throws(()=>prepareOrderOperation({...base,operation:'REFUND',amount:'3',currency:'EGP',...patch}));
});

test('targeted refund preview supports reference contract without execution',()=>{
 const p=prepareOrderOperation({...base,operation:'REFUND',amount:'40.00',currency:'EGP',targetTransactionId:'TX1'});
 assert.deepEqual(p.requestPreview.body.transaction,{amount:40,targetTransactionId:'TX1'});assert.equal(p.executionEnabled,false);assert.ok(p.contractNote);
 for(const patch of [{targetTransactionId:'../TX1'},{operation:'CAPTURE',targetTransactionId:'TX1'}])assert.throws(()=>prepareOrderOperation({...base,operation:'REFUND',amount:'40.00',currency:'EGP',...patch}));
});
