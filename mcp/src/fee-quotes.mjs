import {origin,configurationStatus} from './core.mjs';
import {getJson,readJsonResponse} from './reads.mjs';

import {SafeDiagnostic,responseShape,safeFetch} from './diagnostics.mjs';

function requireRead(c){
  if(c.mode!=='test'||!c.merchantId||!configurationStatus(c).testSecretConfigured||c.financialReads!==true)throw new SafeDiagnostic('CONFIG_REQUIRED');
}
function amount(v){
  if(typeof v!=='string'||!/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(v)||Number(v)<=0)throw Error('Positive decimal string required');
  return v;
}
const moneyString=v=>typeof v==='string'&&/^[0-9]{1,12}(?:\.[0-9]{1,6})?$/.test(v);
const moneyNumber=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12;
function exactInput(input,keys){
  if(!input||Object.keys(input).some(k=>!keys.includes(k)))throw Error('Unexpected input');
}
export async function quoteTransferFee(c,input,fetcher=fetch){
  requireRead(c);exactInput(input,['amount','method']);
  const value=amount(input.amount);
  if(!['card','wallet','bank','instant wallet'].includes(input.method))throw Error('Unsupported transfer method');
  // The documented POST is fee inquiry only. No beneficiary or transfer creation fields.
  const response=await safeFetch(fetcher,origin+'/v2/transfers/fee-inquiry',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:c.secretKey,Accept:'application/json','Content-Type':'application/json'},
    body:JSON.stringify({transfers:[{amount:value,method:input.method}]})});
  const raw=await readJsonResponse(response), d=raw?.data;
  if(!d||!['amount','processingFee','totalAmountDue'].every(k=>moneyString(d[k]))||Number(d.amount)!==Number(value))throw new SafeDiagnostic('FEE_CONTRACT_MISMATCH',{shape:responseShape(d)});
  return {mode:'test',amount:d.amount,processingFee:d.processingFee,totalAmountDue:d.totalAmountDue,method:input.method,quoteOnly:true,financialExecutionEnabled:false};
}
export async function calculatePaymentFee(c,input,fetcher=fetch){
  requireRead(c);exactInput(input,['amount','interactionSource']);
  const value=amount(input.amount);
  if(!['POS','ECOMMERCE'].includes(input.interactionSource))throw Error('Unsupported channel');
  const q=new URLSearchParams({amount:value,interactionSource:input.interactionSource});
  const d=await getJson('/v2/payment-fees/calculate?'+q,c.secretKey,fetcher);
  if(!d||!['amount','fees','totalAmount'].every(k=>moneyNumber(d[k]))||d.amount!==Number(value)||d.interactionSource!==input.interactionSource||!['EGP','USD','GBP','EUR'].includes(d.currency))throw new SafeDiagnostic('FEE_CONTRACT_MISMATCH',{shape:responseShape(d)});
  return {mode:'test',amount:d.amount,fees:d.fees,totalAmount:d.totalAmount,currency:d.currency,interactionSource:d.interactionSource,quoteOnly:true,financialExecutionEnabled:false};
}

/** Report observed sandbox fields without interpreting them as fees or a payable total. */
export async function observePaymentFee(c,input,fetcher=fetch){
  requireRead(c);exactInput(input,['amount','interactionSource']);
  const value=amount(input.amount);
  if(!['POS','ECOMMERCE'].includes(input.interactionSource))throw Error('Unsupported channel');
  const q=new URLSearchParams({amount:value,interactionSource:input.interactionSource});
  const d=await getJson('/v2/payment-fees/calculate?'+q,c.secretKey,fetcher);
  if(!d||!moneyNumber(d.amount)||!moneyNumber(d.originalAmount)||d.originalAmount!==Number(value))
    throw new SafeDiagnostic('FEE_CONTRACT_MISMATCH',{shape:responseShape(d)});
  return {mode:'test',requestedAmount:Number(value),requestedInteractionSource:input.interactionSource,
    returnedAmount:d.amount,returnedOriginalAmount:d.originalAmount,semanticsVerified:false,
    quoteVerified:false,financialExecutionEnabled:false,
    warning:'Observed numeric fields only. Not a verified fee, total payable, currency or payment authorization.'};
}
