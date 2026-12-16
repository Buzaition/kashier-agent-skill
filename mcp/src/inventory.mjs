import {readFileSync} from 'node:fs';
const inventory = JSON.parse(readFileSync(new URL('./api-inventory.json',import.meta.url),'utf8'));
export function coverage() {
  const modules = Object.create(null), methods = Object.create(null);
  let sandboxPreview = 0, offlineContractPreview = 0, publicEndpointVerified = 0, authenticatedEndpointVerified = 0, authenticatedAlternateResponseObserved = 0, authenticatedRecordReadObserved = 0;
  for (const op of inventory.operations) {
    modules[op.module] = (modules[op.module] ?? 0) + 1;
    methods[op.method] = (methods[op.method] ?? 0) + 1;
    if (op.status === 'sandbox_preview') sandboxPreview++;
    if (op.status === 'offline_contract_preview') offlineContractPreview++;
    if (op.verification?.level === 'public_test_origin_observed') publicEndpointVerified++;
    if (['authenticated_empty_list_observed','authenticated_catalog_observed','authenticated_record_read_observed','authenticated_partial_statistics_observed'].includes(op.verification?.level)) authenticatedEndpointVerified++;
    if (op.verification?.level === 'authenticated_record_read_observed') authenticatedRecordReadObserved++;
    if (op.verification?.level === 'authenticated_alternate_response_observed') authenticatedAlternateResponseObserved++;
  }
  return {source:inventory.source,gitBlob:inventory.gitBlob,apiVersion:inventory.apiVersion,
    documented:inventory.operations.length,paths:new Set(inventory.operations.map(x=>x.path)).size,
    modules,methods,sandboxPreview,offlineContractPreview,publicEndpointVerified,authenticatedEndpointVerified,authenticatedAlternateResponseObserved,authenticatedRecordReadObserved,pendingReview:inventory.operations.length-sandboxPreview-offlineContractPreview,
    sandboxVerified:0,productionEnabled:0};
}
export function listOperations({module,query,page=1}={}) {
  if (!Number.isSafeInteger(page) || page<1 || page>1000) throw Error('Invalid page');
  const needle=(query??'').toLowerCase();
  const found=inventory.operations.filter(op=>(!module||op.module.toLowerCase()===module.toLowerCase())&&
    (!needle||[op.operationId,op.path,op.method,op.module].some(v=>v.toLowerCase().includes(needle))));
  return {total:found.length,page,pageSize:25,operations:found.slice((page-1)*25,page*25).map(op=>({...op}))};
}
