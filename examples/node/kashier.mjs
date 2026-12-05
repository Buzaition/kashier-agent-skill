import {createHmac,timingSafeEqual} from 'node:crypto';
export function verifyWebhook(body, signature, key) {
  const d=body?.data, keys=d?.signatureKeys;
  if(typeof key!=='string'||!key||typeof signature!=='string'||!/^[a-f0-9]{64}$/i.test(signature)||!Array.isArray(keys)||new Set(keys).size!==keys.length) return false;
  if(!['amount','currency','merchantOrderId','transactionId','status'].every(k=>keys.includes(k))) return false;
  if(!keys.every(k=>typeof k==='string'&&/^[A-Za-z0-9_]+$/.test(k)&&Object.hasOwn(d,k)&&['string','number','boolean'].includes(typeof d[k]))) return false;
  try {
    const canonical=[...keys].sort().map(k=>k+'='+encodeURIComponent(String(d[k]))).join('&');
    return timingSafeEqual(createHmac('sha256',key).update(canonical).digest(),Buffer.from(signature,'hex'));
  } catch {return false;}
}
// Signature validity is NOT authorization to fulfill. Reconcile operation and match persisted order.
export async function createSession(config, payload, fetcher=fetch) {
  const {mode,secretKey,apiKey,merchantId}=config;
  if(!['test','live'].includes(mode)||!secretKey||!apiKey||!merchantId) throw Error('Invalid configuration');
  if(mode==='live'&&config.allowLive!==true) throw Error('Live disabled');
  if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(payload.amount)||typeof payload.amount!=='string'||Number(payload.amount)<=0||!['EGP','USD','GBP','EUR'].includes(payload.currency)||!payload.order||!payload.customer?.email||!payload.customer?.reference) throw Error('Invalid order');
  const host=mode==='test'?'https://test-api.kashier.io':'https://api.kashier.io';
  const {amount,currency,order,customer}=payload;
  const response=await fetcher(host+'/v3/payment/sessions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:secretKey,'api-key':apiKey,'Content-Type':'application/json'},body:JSON.stringify({amount,currency,order,customer,merchantId,expireAt:new Date(Date.now()+1800000).toISOString(),maxFailureAttempts:3,type:'one-time',merchantRedirect:config.returnUrl,serverWebhook:config.webhookUrl})});
  if(!response.ok) throw Error('Kashier HTTP '+response.status+'; reconcile before retry');
  const data=await response.json(), url=new URL(data.sessionUrl);
  if(url.origin!=='https://payments.kashier.io'||url.username||url.password||typeof data._id!=='string'||!data._id) throw Error('Unexpected session response; reconcile');
  return {id:data._id,url:url.href};
}
