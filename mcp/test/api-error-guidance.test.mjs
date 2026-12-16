import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseApiError} from '../src/api-error-guidance.mjs';
test('HTTP validation indicators remain hypotheses with no automatic retry',()=>{
 const r=diagnoseApiError({code:'HTTP_ERROR',httpStatus:400,indicators:['validation'],operationKind:'read'});
 assert.deepEqual(r.possibleCategories,['REQUEST_VALIDATION']);assert.equal(r.causeConfirmed,false);assert.equal(r.automaticRetryAllowed,false);
});
test('access and environment indicators do not disclose keys or authorize changes',()=>{
 const r=diagnoseApiError({code:'HTTP_ERROR',httpStatus:403,indicators:['ipRestriction','environmentMismatch','secretKey'],operationKind:'write'});
 for(const c of ['ACCESS_DENIED','IP_ALLOWLIST','ENVIRONMENT','KEY_TYPE'])assert.ok(r.possibleCategories.includes(c));
 assert.ok(r.checks.some(s=>s.includes('ambiguous write')));assert.equal(r.financialExecutionEnabled,false);
});
test('network and identity diagnostics fail closed and reject arbitrary input',()=>{
 assert.ok(diagnoseApiError({code:'TIMEOUT'}).possibleCategories.includes('CONNECTIVITY'));
 assert.ok(diagnoseApiError({code:'MERCHANT_MISMATCH'}).possibleCategories.includes('IDENTITY_MISMATCH'));
 for(const p of [{code:'HTTP_ERROR'},{code:'HTTP_ERROR',httpStatus:200},{code:'TIMEOUT',indicators:['private-token']},{code:'TIMEOUT',raw:'secret'},{code:'TIMEOUT',operationKind:'execute'}])assert.throws(()=>diagnoseApiError(p));
});
