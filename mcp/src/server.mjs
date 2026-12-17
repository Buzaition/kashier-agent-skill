import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { config, configurationStatus, createSandboxSession, getSandboxSession, docs } from './core.mjs';

import { coverage, listOperations } from './inventory.mjs';

import { listConstants, lookupSandboxOrder, listSandboxTransactions } from './reads.mjs';

import { prepareOrderOperation } from './order-operations.mjs';

import { listMerchantResource, getMerchantResource } from './merchant-resources.mjs';

import { prepareMerchantWrite } from './merchant-writes.mjs';

import {financialTools,readFinancialResource} from './financial-reads.mjs';

import {quoteTransferFee,calculatePaymentFee,observePaymentFee} from './fee-quotes.mjs';

import {safeDiagnostic} from './diagnostics.mjs';

import {extendedTools,readExtended} from './extended-reads.mjs';

import {reconciliationTools,readReconciliation} from './reconciliation-reads.mjs';

import {administrationTools,readAdministration} from './administration-reads.mjs';

import {listPaymentSessions,readPaymentLinkStatistics} from './session-statistics.mjs';

import {inspectSession,verifyPayment,verifyRefund} from './payment-verification.mjs';

import {inspectLifecycle,prepareAbandon,additionalSessionContracts} from './session-lifecycle.mjs';

import {diagnoseApiError,errorIndicators,diagnosticCodes} from './api-error-guidance.mjs';

import {verifySandboxWebhook,webhookSelfTest,signedFieldNames} from './webhook-intelligence.mjs';

import {settlementTools,readSettlementReporting} from './settlement-reporting.mjs';

import {balanceTools,readBalanceReporting} from './balance-reporting.mjs';

import {webhookReadTools,readWebhookMetadata} from './webhook-reads.mjs';

const reply = value => ({content:[{type:'text',text:JSON.stringify(value)}]});
const failure = message => ({isError:true,content:[{type:'text',text:message}]});
const diagnosticFailure=(message,error)=>failure(JSON.stringify({message,...safeDiagnostic(error)}));
export function createServer() {
  const server = new McpServer({name:'kashier-mcp',version:'0.1.0'});
  server.registerTool('kashier_config_status',{
    description:'Report local test configuration presence without exposing credentials. No network check.',
    inputSchema:z.object({}),annotations:{readOnlyHint:true,openWorldHint:false}
  },async()=>reply(configurationStatus(config())));
  server.registerTool('kashier_api_docs',{
    description:'Get official API reference and OpenAPI links. Does not fetch or execute endpoints.',
    inputSchema:z.object({}),annotations:{readOnlyHint:true,openWorldHint:false}
  },async()=>reply({reference:docs,openapi:'https://developers.kashier.io/openapi.yaml'}));
  server.registerTool('kashier_create_sandbox_session',{
    description:'Create a synthetic test checkout only. Requires operator-enabled sandbox writes and unique mcp-test- reference. Do not retry an ambiguous failure without reconciliation.',
    inputSchema:z.object({order:z.string().regex(/^mcp-test-[A-Za-z0-9_-]{1,80}$/),amount:z.string().max(12),currency:z.enum(['EGP','USD','GBP','EUR'])}),
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:true}
  },async input=>{
    try { return reply(await createSandboxSession(config(),input)); }
    catch { return failure('Sandbox session not confirmed. Check local configuration and reconcile with Kashier before retrying.'); }
  });
  server.registerTool('kashier_get_sandbox_session',{
    description:'Read a test session status, only for the configured test merchant. Not proof of payment or fulfillment authorization.',
    inputSchema:z.object({sessionId:z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)}),
    annotations:{readOnlyHint:true,openWorldHint:true}
  },async({sessionId})=>{
    try { return reply(await getSandboxSession(config(),sessionId)); }
    catch { return failure('Sandbox lookup failed or session identity could not be verified.'); }
  });
  server.registerTool('kashier_api_coverage',{
    description:'Summarize the pinned public API operation inventory; coverage is not sandbox verification.',
    inputSchema:z.object({}),annotations:{readOnlyHint:true,openWorldHint:false}
  },async()=>reply(coverage()));
  server.registerTool('kashier_list_api_operations',{
    description:'Browse documented operation metadata offline. Listing is not permission to execute an operation.',
    inputSchema:z.object({module:z.string().max(80).optional(),query:z.string().max(100).optional(),page:z.number().int().min(1).max(1000).optional()}),
    annotations:{readOnlyHint:true,openWorldHint:false}
  },async input=>reply(listOperations(input)));
  const refSchema=z.object({page:z.number().int().min(1).max(1000).optional(),query:z.string().max(100).optional()});
  for(const [kind,name,description] of [
    ['banks','kashier_list_banks','List bank-level names and abbreviations, excluding branch data.'],
    ['cities','kashier_list_cities','List Egyptian governorates and subdivision codes.'],
    ['countries','kashier_list_countries','List countries and dialing codes without embedded flags.'],
    ['industries','kashier_list_industries','List industries and sectors.'],
    ['methods','kashier_list_payment_methods','List public payment method names, not merchant entitlement.']
  ]){
    server.registerTool(name,{description:description+' Uses the test API public reference endpoint.',inputSchema:refSchema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
      try{return reply(await listConstants(kind,input));}catch{return failure('Reference lookup failed.');}
    });
  }
  const orderSchema=z.object({order:z.string().regex(/^mcp-test-[A-Za-z0-9_-]{1,80}$/),page:z.number().int().min(1).max(1000).optional()});
  for(const [name,fn,description] of [
    ['kashier_lookup_sandbox_order',lookupSandboxOrder,'Look up exact synthetic order and sanitized reconciliation records.'],
    ['kashier_list_sandbox_transactions',listSandboxTransactions,'List sanitized transactions for an exact synthetic order and configured test merchant.']
  ]){
    server.registerTool(name,{description:description+' Not fulfillment authorization.',inputSchema:orderSchema,annotations:{readOnlyHint:true,openWorldHint:true}},async({order,page})=>{
      try{return reply(await fn(config(),order,{page}));}catch{return failure('Sandbox read failed or identity could not be verified.');}
    });
  }
  server.registerTool('kashier_prepare_sandbox_order_operation',{
    description:'Prepare an offline refund, capture, void or reversal request preview for a synthetic order. Never executes or authorizes a financial operation.',
    inputSchema:z.object({operation:z.enum(['REFUND','CAPTURE','VOID','REVERSAL']),orderId:z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),merchantOrderId:z.string().regex(/^mcp-test-[A-Za-z0-9_-]{1,80}$/),amount:z.string().max(12).optional(),currency:z.enum(['EGP','USD','GBP','EUR']).optional(),targetTransactionId:z.string().max(128).optional(),reason:z.string().max(200).optional()}),
    annotations:{readOnlyHint:true,openWorldHint:false}
  },async input=>{
    try{return reply(prepareOrderOperation(input));}catch{return failure('Invalid operation preview input. No request was sent.');}
  });
  for(const [kind,label] of [['payment_links','payment links'],['payment_pages','payment pages'],['customers','customer identifiers only'],['products','products'],['categories','categories']]){
    server.registerTool('kashier_list_sandbox_'+kind,{
      description:'List minimized '+label+' for the configured test merchant. Requires operator opt-in; no production access.',
      inputSchema:z.object({page:z.number().int().min(1).max(1000).optional()}),
      annotations:{readOnlyHint:true,openWorldHint:true}
    },async input=>{
      try{return reply(await listMerchantResource(config(),kind,input));}catch(error){return diagnosticFailure('Sandbox resource list unavailable or identity could not be verified.',error);}
    });
    server.registerTool('kashier_get_sandbox_'+kind,{
      description:'Get minimized '+label+' by exact provider identifier for the configured test merchant. Requires operator opt-in.',
      inputSchema:z.object({id:z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)}),
      annotations:{readOnlyHint:true,openWorldHint:true}
    },async({id})=>{
      try{return reply(await getMerchantResource(config(),kind,id));}catch(error){return diagnosticFailure('Sandbox resource lookup unavailable or identity could not be verified.',error);}
    });
  }
  server.registerTool('kashier_prepare_sandbox_merchant_write',{
    description:'Prepare a non-executable offline create/update/delete request for synthetic links, pages, customers, products or categories. No network call. No product delete documented.',
    inputSchema:z.strictObject({resource:z.enum(['payment_link','payment_page','customer','product','category']),action:z.enum(['create','update','delete']),id:z.string().max(128).optional(),name:z.string().max(90).optional(),amount:z.string().max(12).optional(),currency:z.enum(['EGP','USD','GBP','EUR']).optional()}),
    annotations:{readOnlyHint:true,openWorldHint:false}
  },async input=>{
    try{return reply(prepareMerchantWrite(input));}catch{return failure('Invalid or unsupported merchant write preview. No request was sent.');}
  });
  for(const t of financialTools){
    server.registerTool(t.name,{
      description:'Read minimized '+t.operation+' records for an explicitly enabled test merchant. Does not initiate transfers or settlement.',
      inputSchema:t.list?(t.paged?z.strictObject({page:z.number().int().min(1).max(1000).optional()}):z.strictObject({})):z.strictObject({id:z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)}),
      annotations:{readOnlyHint:true,openWorldHint:true}
    },async input=>{try{return reply(await readFinancialResource(config(),t.operation,input));}catch{return failure('Financial test read unavailable or identity could not be verified.');}});
  }
  server.registerTool('kashier_quote_sandbox_transfer_fee',{
    description:'Request a test payout fee quote only, never creates a transfer. May require payout permission and IP allowlist.',
    inputSchema:z.strictObject({amount:z.string().max(12),method:z.enum(['card','wallet','bank','instant wallet'])}),
    annotations:{readOnlyHint:true,openWorldHint:true}
  },async input=>{try{return reply(await quoteTransferFee(config(),input));}catch(error){return diagnosticFailure('Test transfer fee inquiry unavailable; verify permission, IP allowlist and test support.',error);}});
  server.registerTool('kashier_calculate_sandbox_payment_fee',{
    description:'Calculate a test payment fee quote without creating a payment.',
    inputSchema:z.strictObject({amount:z.string().max(12),interactionSource:z.enum(['POS','ECOMMERCE'])}),
    annotations:{readOnlyHint:true,openWorldHint:true}
  },async input=>{try{return reply(await calculatePaymentFee(config(),input));}catch(error){return diagnosticFailure('Test payment fee inquiry unavailable; verify permission and test support.',error);}});
  server.registerTool('kashier_observe_sandbox_payment_fee_response',{
    description:'Inspect observed alternate sandbox fee response fields without interpreting them as a fee or payable total. Read only, no payment creation.',
    inputSchema:z.strictObject({amount:z.string().max(12),interactionSource:z.enum(['POS','ECOMMERCE'])}),
    annotations:{readOnlyHint:true,openWorldHint:true}
  },async input=>{try{return reply(await observePaymentFee(config(),input));}catch(error){return diagnosticFailure('Alternate fee response unavailable.',error);}});
  for(const t of extendedTools){
    const schema=t.kind==='banks'?z.strictObject({amount:z.string().max(12)}):
      t.kind==='plans'?z.strictObject({amount:z.string().max(12),currency:z.enum(['EGP','USD','EUR','GBP']),fiId:z.string().max(128)}):
      t.kind==='list'?z.strictObject({page:z.number().int().min(1).max(1000).optional()}):
      t.kind==='detail'?z.strictObject({id:z.string().max(128)}):z.strictObject({});
    server.registerTool(t.name,{description:'Test-only read: '+t.operation+'. No payment or payout execution. Provider contract verification pending.',
      inputSchema:schema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
        try{return reply(await readExtended(config(),t.operation,input));}
        catch(error){return diagnosticFailure('Extended test read unavailable or contract unconfirmed.',error);}
      });
  }
  for(const t of reconciliationTools){
    const identifier=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
    const page=z.number().int().min(1).max(1000).optional();
    const schema=t.kind==='eligible'?z.strictObject({page}):
      ['pageList','requestList'].includes(t.kind)?z.strictObject({id:identifier,page}):z.strictObject({id:identifier});
    server.registerTool(t.name,{description:'Read minimized test reconciliation data: '+t.operation+'. Not authorization for fulfillment or settlement.',
      inputSchema:schema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
      try{return reply(await readReconciliation(config(),t.operation,input));}
      catch(error){return diagnosticFailure('Test reconciliation read unavailable or identity unverified.',error);}
    });
  }
  for(const t of administrationTools){
    const id=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),page=z.number().int().min(1).max(1000).optional();
    const schema=t.kind==='batchList'?z.strictObject({currency:z.enum(['EGP','USD','EUR','GBP']),page}):
      t.kind==='batchItem'?z.strictObject({id,batchId:id}):
      t.kind==='terminalList'?z.strictObject({page}):t.kind==='linkEvents'?z.strictObject({id,page}):z.strictObject({id});
    server.registerTool(t.name,{description:'Minimized test-only administration read: '+t.operation+'. No writes, sharing or financial execution.',
      inputSchema:schema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
        try{return reply(await readAdministration(config(),t.operation,input));}
        catch(error){return diagnosticFailure('Test administration read unavailable or identity unverified.',error);}
      });
  }
  for(const [name,fn,description] of [
    ['kashier_list_sandbox_payment_sessions',listPaymentSessions,'List minimized sessions from the default provider page only. No fulfillment authorization.'],
    ['kashier_get_sandbox_payment_link_statistics',readPaymentLinkStatistics,'Read partial payment link statistics without inferring currency.']
  ]){
    server.registerTool(name,{description,inputSchema:z.strictObject({}),annotations:{readOnlyHint:true,openWorldHint:true}},async()=>{
      try{return reply(await fn(config()));}catch(error){return diagnosticFailure('Session or statistics test read unavailable or unverified.',error);}
    });
  }
  const verificationId=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
  const expectedPayment={sessionId:verificationId,merchantOrderId:verificationId,amount:z.string().max(13),currency:z.enum(['EGP','USD','EUR','GBP'])};
  for(const [name,fn,inputSchema,description] of [
    ['kashier_inspect_sandbox_session',inspectSession,z.strictObject({sessionId:verificationId}),'Inspect bound test session identifiers and amount; no payment or fulfillment proof.'],
    ['kashier_verify_sandbox_payment',verifyPayment,z.strictObject(expectedPayment),'Compare independently supplied expected payment against test session and exact order capture. Read only; never authorizes fulfillment.'],
    ['kashier_verify_sandbox_refund',verifyRefund,z.strictObject({...expectedPayment,refundTransactionId:verificationId,refundAmount:z.string().max(13)}),'Verify exact test refund transaction and consistent totals. No refund execution.']
  ]){
    server.registerTool(name,{description,inputSchema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
      try{return reply(await fn(config(),input));}catch(error){return diagnosticFailure('Test payment evidence unavailable or inconsistent.',error);}
    });
  }
  for(const [name,fn,description] of [
    ['kashier_inspect_sandbox_session_lifecycle',inspectLifecycle,'Inspect additional reference session route with exact expected identity and amount. Provider compatibility pending.'],
    ['kashier_prepare_sandbox_abandon_session',prepareAbandon,'Read synthetic session and prepare a non-executable abandon preview only if open and zero capture. Never sends PATCH.']
  ]){
    server.registerTool(name,{description,inputSchema:z.strictObject(expectedPayment),annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
      try{return reply(await fn(config(),input));}catch(error){return diagnosticFailure('Test session lifecycle evidence unavailable or inconsistent.',error);}
    });
  }
  server.registerTool('kashier_additional_session_contracts',{description:'List two reference integration session routes outside pinned OpenAPI. Not verified or executable.',inputSchema:z.strictObject({}),annotations:{readOnlyHint:true,openWorldHint:false}},async()=>reply(additionalSessionContracts()));
  server.registerTool('kashier_diagnose_api_error',{description:'Offline troubleshooting guidance from sanitized diagnostic codes, HTTP status and fixed indicators. No root cause guarantee, retries or financial execution.',inputSchema:z.strictObject({code:z.enum(diagnosticCodes),httpStatus:z.number().int().min(100).max(599).optional(),indicators:z.array(z.enum(errorIndicators)).max(15).optional(),operationKind:z.enum(['read','write','unknown']).optional()}),annotations:{readOnlyHint:true,openWorldHint:false}},async input=>{try{return reply(diagnoseApiError(input));}catch{return failure('Invalid diagnostic metadata.');}});
  server.registerTool('kashier_webhook_signature_self_test',{description:'Run public payment webhook signature fixture and negative controls offline. No merchant keys or network calls.',inputSchema:z.strictObject({}),annotations:{readOnlyHint:true,openWorldHint:false}},async()=>reply(webhookSelfTest()));
  server.registerTool('kashier_verify_sandbox_webhook_signature',{description:'Verify only allowlisted signed payment fields with the locally configured test Payment API Key. Never submit a raw webhook, card data or credentials. No event, replay, transaction or fulfillment proof.',inputSchema:z.strictObject({signedData:z.strictObject(Object.fromEntries(signedFieldNames.map(k=>[k,z.union([z.string().max(256),z.number()]).optional()]))),signatureKeys:z.array(z.enum(signedFieldNames)).max(11),signature:z.string().regex(/^[a-fA-F0-9]{64}$/).length(64)}),annotations:{readOnlyHint:true,openWorldHint:false}},async input=>{try{return reply(verifySandboxWebhook(config(),input));}catch{return failure('Test payment signature verification unavailable.');}});
  for(const t of settlementTools){
    const identifier=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),page=z.number().int().min(1).max(1000).optional();
    const inputSchema=t.kind==='windows'?z.strictObject({page,status:z.enum(['all','open','in_progress','closed','failed']).optional()}):t.kind==='window'?z.strictObject({windowId:identifier}):t.kind==='batch'?z.strictObject({windowId:identifier,batchId:identifier}):z.strictObject({page});
    server.registerTool(t.name,{description:'Test-only settlement reporting: '+t.operation+'. Requires financial read opt-in. No bank receipt proof, settlement initiation or export.',inputSchema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
      try{return reply(await readSettlementReporting(config(),t.operation,input));}catch(error){return diagnosticFailure('Test settlement reporting unavailable or ownership unverified.',error);}
    });
  }
  for(const t of balanceTools){
    const accountId=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
    const inputSchema=t.kind==='search'?z.strictObject({query:z.string().max(80)}):t.kind==='overview'?z.strictObject({accountId}):z.strictObject({accountId,page:z.number().int().min(1).max(1000).optional()});
    server.registerTool(t.name,{description:'Test-only account reporting: '+t.operation+'. Requires financial read opt-in. No payouts, exports or inferred balances.',inputSchema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
      try{return reply(await readBalanceReporting(config(),t.operation,input));}catch(error){return diagnosticFailure('Test account reporting unavailable or ownership unverified.',error);}
    });
  }
  for(const t of webhookReadTools){
    const inputSchema=t.kind==='list'?z.strictObject({}):z.strictObject({resourceId:z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)});
    server.registerTool(t.name,{description:'Test-only webhook metadata: '+t.operation+'. Mixed provider modes filtered; no URLs, headers, payloads, resend or mutation.',inputSchema,annotations:{readOnlyHint:true,openWorldHint:true}},async input=>{
      try{return reply(await readWebhookMetadata(config(),t.operation,input));}catch(error){return diagnosticFailure('Test webhook metadata unavailable or ownership unverified.',error);}
    });
  }
  return server;
}
const handle = serveStdio(createServer);
process.on('SIGINT',()=>{void handle.close()});
process.on('SIGTERM',()=>{void handle.close()});
