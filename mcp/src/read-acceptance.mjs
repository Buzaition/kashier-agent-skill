import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {listMerchantResource} from './merchant-resources.mjs';
import {safeDiagnostic,SafeDiagnostic} from './diagnostics.mjs';

const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12;
export function feeObservation(d,requestedAmount){
  if(!d||typeof d!=='object'||Array.isArray(d))throw new SafeDiagnostic('RESPONSE_SHAPE');
  return {requestedAmount,returnedAmount:numeric(d.amount)?d.amount:null,
    returnedOriginalAmount:numeric(d.originalAmount)?d.originalAmount:null,
    semanticsVerified:false};
}
export async function runReadAcceptance(c,fetcher=fetch){
  const status=configurationStatus(c);
  if(c.mode!=='test'||!status.merchantConfigured||!status.testSecretConfigured||!status.sandboxMerchantReadsEnabled||!status.sandboxFinancialReadsEnabled)
    throw new SafeDiagnostic('CONFIG_REQUIRED');
  const results=[];
  for(const kind of ['payment_links','payment_pages','customers','products','categories']){
    try{
      const r=await listMerchantResource(c,kind,{},fetcher);
      results.push({resource:kind,ok:true,recordCount:r.items.length});
    }catch(error){results.push({resource:kind,ok:false,...safeDiagnostic(error)});}
  }
  const feeObservations=[];
  for(const value of ['100.00','250.00']){
    try{
      const q=new URLSearchParams({amount:value,interactionSource:'ECOMMERCE'});
      const d=await getJson('/v2/payment-fees/calculate?'+q,c.secretKey,fetcher);
      feeObservations.push({ok:true,...feeObservation(d,Number(value))});
    }catch(error){feeObservations.push({ok:false,requestedAmount:Number(value),...safeDiagnostic(error)});}
  }
  return {mode:'test',results,feeObservations,financialExecutionEnabled:false};
}
