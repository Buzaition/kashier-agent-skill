// Local operator-only diagnostic. Not an MCP tool. Never prints response values.
import {config,configurationStatus} from '../src/core.mjs';
import {getJson} from '../src/reads.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
const c=config();
if(c.mode!=='test'||!c.merchantId||!configurationStatus(c).testSecretConfigured||c.financialReads!==true){
  console.error('Test credentials and financial read opt-in required.');
  process.exitCode=1;
}else{
  try{
    const d=await getJson('/v2/payment-fees/calculate?amount=100.00&interactionSource=ECOMMERCE',c.secretKey,fetch);
    if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Unexpected root');
    // Field names are for the local operator to review before sharing. Unknown
    // names can themselves contain private data, so redact suspicious names.
    const type=v=>v===null?'null':Array.isArray(v)?'array':typeof v;
    const fields=Object.keys(d).slice(0,50).map(k=>({field:/^[A-Za-z_][A-Za-z0-9_]{0,47}$/.test(k)&&!/(?:secret|token|password|authorization|api.?key|email|phone|card.?number|account.?number|merchant.?id)/i.test(k)?k:'[redacted field name]',type:type(d[k])}));
    console.log(JSON.stringify({mode:'test',fields,unknownValuesOmitted:true},null,2));
  }catch(error){console.error(JSON.stringify(safeDiagnostic(error)));process.exitCode=1;}
}
