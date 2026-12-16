import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {coverage,listOperations} from '../src/inventory.mjs';
test('catalog counts distinguish documented from executable',()=>{
  const c=coverage();
  assert.equal(c.documented,159);
  assert.equal(c.paths,132);
  assert.equal(Object.keys(c.modules).length,21);
  assert.deepEqual({...c.methods},{POST:39,GET:94,PUT:16,DELETE:10});
  assert.equal(c.sandboxPreview,52);
  assert.equal(c.pendingReview,88);
  assert.equal(c.sandboxVerified,0);
  assert.equal(c.offlineContractPreview,19);
  assert.equal(c.publicEndpointVerified,1);
  assert.equal(c.authenticatedEndpointVerified,11);
  assert.equal(c.authenticatedRecordReadObserved,1);
  assert.equal(c.authenticatedAlternateResponseObserved,1);
  assert.equal(c.productionEnabled,0);
});
test('inventory is pinned to the checked-in Git blob, normalizing Windows line endings',()=>{
  const bytes=Buffer.from(readFileSync(new URL('../../specs/kashier.openapi.yaml',import.meta.url),'utf8').replace(/\r\n/g,'\n'));
  const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(hash,coverage().gitBlob);
});
test('pagination accounts for unique operations; GET is not automatically executable',()=>{
  const items=Array.from({length:7},(_,i)=>listOperations({page:i+1}).operations).flat();
  assert.equal(new Set(items.map(x=>x.operationId)).size,159);
  const saves=listOperations({query:'saveImportedCustomers'}).operations;
  assert.equal(saves[0].method,'GET');
  assert.equal(saves[0].status,'pending_review');
  assert.equal(listOperations({module:'Payment sessions'}).total,3);
  assert.throws(()=>listOperations({page:0}));
});
