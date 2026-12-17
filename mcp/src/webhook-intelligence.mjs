// Payment webhooks only. No payout signing, raw payload logging, or execution.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {configurationStatus} from './core.mjs';
import {minorUnits} from './payment-verification.mjs';
export const signedFieldNames=['amount','currency','merchantOrderId','kashierOrderId','transactionId','status','channel','method','orderReference','transactionResponseCode','merchantId'];
const required=['amount','currency','merchantOrderId','kashierOrderId','transactionId','status'];
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const ident=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)||typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const encode=v=>encodeURIComponent(String(v)).replace(/[!'()*]/g,ch=>'%'+ch.charCodeAt(0).toString(16).toUpperCase());
const scalar=v=>typeof v==='string'&&v.length<=256||typeof v==='number'&&Number.isFinite(v);
function canonical(data,keys){
 if(!obj(data)||!Array.isArray(keys)||keys.length<required.length||keys.length>signedFieldNames.length||new Set(keys).size!==keys.length||
    keys.some(k=>!signedFieldNames.includes(k)||!Object.hasOwn(data,k)||!scalar(data[k]))||
    Object.keys(data).some(k=>!keys.includes(k))||required.some(k=>!keys.includes(k)))return null;
 if(!minorUnits(data.amount)||!['EGP','USD','EUR','GBP'].includes(data.currency)||!['SUCCESS','FAILURE','PENDING'].includes(data.status)||
    !['merchantOrderId','kashierOrderId','transactionId'].every(k=>ident(data[k]))||
    (keys.includes('merchantId')&&!ident(data.merchantId)))return null;
 try{return [...keys].sort().map(k=>k+'='+encode(data[k])).join('&');}catch{return null;}
}
export function verifyPaymentSignature(data,keys,signature,key){
 if(typeof key!=='string'||!key||typeof signature!=='string'||!/^[a-fA-F0-9]{64}$/.test(signature)||signature.length!==64)return false;
 const message=canonical(data,keys);
 if(message===null)return false;
 return timingSafeEqual(createHmac('sha256',key).update(message).digest(),Buffer.from(signature,'hex'));
}
const safety={mode:'test',eventTypeVerified:false,replayProtectionVerified:false,providerTransactionVerified:false,fulfillmentVerified:false,financialExecutionEnabled:false,settlementVerified:false};
export function verifySandboxWebhook(c,input){
 const s=configurationStatus(c);
 if(c.mode!=='test'||!s.testSecretConfigured||!s.merchantConfigured||!s.paymentKeyConfigured||typeof c.apiKey!=='string'||c.apiKey.startsWith('ksk_'))throw Error('Test payment key configuration required');
 if(!obj(input)||Object.keys(input).some(k=>!['signedData','signatureKeys','signature'].includes(k)))throw Error('Invalid signature input');
 const valid=verifyPaymentSignature(input.signedData,input.signatureKeys,input.signature,c.apiKey);
 const merchantSigned=Array.isArray(input.signatureKeys)&&input.signatureKeys.includes('merchantId');
 const merchantIdentityVerified=valid&&merchantSigned&&input.signedData.merchantId===c.merchantId;
 return {...safety,signatureValid:valid,merchantIdentityVerified,merchantMismatch:valid&&merchantSigned&&!merchantIdentityVerified,requiresIndependentProviderLookup:true,
  warning:'Signature verification alone does not authorize financial state changes. Verify persisted order, exact provider transaction, event operation, replay protection and merchant binding independently. Do not submit raw webhook payloads.'};
}
// Public provider example fixture (not an account credential).
export function webhookSelfTest(){
 const data={amount:1,channel:'online | e-commerce',currency:'EGP',kashierOrderId:'9ad06b17-755b-4e21-9774-aff3e2726ac9',merchantOrderId:1653481557813,method:'card',orderReference:'TEST-ORD-38855',status:'SUCCESS',transactionId:'TX-249893963',transactionResponseCode:'00'};
 const keys=Object.keys(data).reverse(),sig='9610477b2255b2a8ef84fd89adfaa5f1305ff9c20324205851890f1ea03109f4';
 const checks={officialVector:verifyPaymentSignature(data,keys,sig,'11111'),tamperedAmountRejected:!verifyPaymentSignature({...data,amount:2},keys,sig,'11111'),wrongKeyRejected:!verifyPaymentSignature(data,keys,sig,'wrong'),duplicateKeysRejected:!verifyPaymentSignature(data,[...keys,keys[0]],sig,'11111')};
 return {fixture:'public_documentation_vector',checks,passed:Object.values(checks).every(Boolean),providerDeliveryVerified:false,financialExecutionEnabled:false};
}
