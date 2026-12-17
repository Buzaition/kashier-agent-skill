// Offline request preparation only. Never sends a provider request.
const contracts=Object.freeze({
  "REFUND": {
    "operationId": "refundOrder",
    "path": "/v3/payment/refund/{orderId}",
    "conditions": [
      "Transactions Write permission",
      "Match merchant, test order, currency and provider order ID",
      "Verify captured less refunded and pending refunds; available balance must cover amount",
      "Reconcile ambiguous outcome before retry"
    ]
  },
  "CAPTURE": {
    "operationId": "captureOrder",
    "path": "/v3/payment/capture/{orderId}",
    "conditions": [
      "Authorize-and-capture enabled",
      "Match merchant, test order, currency and provider order ID",
      "Verify unexpired authorization and remaining uncaptured amount",
      "Reconcile ambiguous outcome before retry"
    ]
  },
  "VOID": {
    "operationId": "voidOrder",
    "path": "/v3/payment/void/{orderId}",
    "conditions": [
      "Transactions Write permission",
      "Match merchant, test order, currency and provider order ID",
      "Verify exact target transaction, unsettled state and remaining voidable amount",
      "Reconcile ambiguous outcome before retry"
    ]
  },
  "REVERSAL": {
    "operationId": "reverseOrder",
    "path": "/v3/payment/reversal/{orderId}",
    "conditions": [
      "Verify eligible POS or BNPL rail; ordinary online cards normally use void/refund",
      "Match merchant, test order and provider order ID",
      "Confirm provider-supported reversal contract and state",
      "Reconcile ambiguous outcome before retry"
    ]
  }
});
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function minorUnits(v){
  if(typeof v!=='string'||!/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(v))throw Error('Use a positive decimal amount with up to two fractional digits');
  const [whole,fraction='']=v.split('.');
  const minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(minor<=0)throw Error('Amount must be positive');
  return minor;
}
export function prepareOrderOperation(input){
  if(!input||!Object.hasOwn(contracts,input.operation)||!validId(input.orderId)||
    typeof input.merchantOrderId!=='string'||!/^mcp-test-[A-Za-z0-9_-]{1,80}$/.test(input.merchantOrderId))throw Error('Invalid synthetic order or operation');
  const {operation,orderId,merchantOrderId}=input;
  const contract=contracts[operation];
  const body={apiOperation:operation};
  if(operation==='REVERSAL'){
    if(input.amount!==undefined||input.targetTransactionId!==undefined||input.reason!==undefined||input.currency!==undefined)throw Error('Reversal preview accepts only order identifiers');
  }else{
    if(!['EGP','USD','GBP','EUR'].includes(input.currency))throw Error('Expected order currency is required for the plan');
    const minor=minorUnits(input.amount);
    body.transaction={amount:minor/100};
    if(operation==='VOID'){
      if(!validId(input.targetTransactionId))throw Error('Void requires targetTransactionId');
      body.transaction.targetTransactionId=input.targetTransactionId;
    }else if(input.targetTransactionId!==undefined){
      if(operation!=='REFUND'||!validId(input.targetTransactionId))throw Error('Invalid target transaction for operation');
      body.transaction.targetTransactionId=input.targetTransactionId;
    }
    if(input.reason!==undefined){
      if(operation!=='REFUND'||typeof input.reason!=='string'||input.reason.length>200)throw Error('Invalid refund reason');
      body.reason=input.reason;
    }
  }
  const common=operation!=='REVERSAL';
  return {mode:'test',kind:'offline_request_preview',executionEnabled:false,providerVerified:false,
    merchantOrderId,expectedCurrency:input.currency??null,
    ...(operation==='REFUND'&&input.targetTransactionId!==undefined?{contractNote:'Targeted refund field observed in a reference integration; absent from pinned RefundRequest schema. Verify with provider before execution.'}:{}),
    documentedOperation:contract.operationId,
    documentedAlias:{method:'PUT',path:contract.path.replace('{orderId}',orderId),originConfirmed:false},
    requestPreview:{method:'PUT',origin:common?'https://test-fep.kashier.io':null,path:common?'/v3/orders/'+orderId:contract.path.replace('{orderId}',orderId),authentication:'raw secret key in Authorization header',body},
    prerequisites:[...contract.conditions,'Resolve provider contract and run independent sandbox acceptance before execution','Obtain operator authorization outside model-controlled input'],
    warning:'Not sent to Kashier. Not proof of eligibility, funds, refund, capture, void or reversal.'};
}
