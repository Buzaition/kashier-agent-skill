// Only fixed diagnostic codes, HTTP status and allowlisted shape types are exposed.
const codes=new Set(['HTTP_ERROR','NETWORK_ERROR','TIMEOUT','INVALID_JSON','BODY_TOO_LARGE','MISSING_BODY','CONFIG_REQUIRED','RESPONSE_SHAPE','PAGE_LIMIT','MERCHANT_MISMATCH','IDENTITY_MISMATCH','FEE_CONTRACT_MISMATCH']);
const stages=new Set(['WEBHOOK_CONFIGURATION_READ','TRANSACTION_DETAIL_READ','TRANSFER_DETAIL_READ','ORDER_OWNERSHIP_READ','WEBHOOK_DELIVERY_RECORDS_READ']);
const type=v=>v===null?'null':Array.isArray(v)?'array':v===undefined?'missing':typeof v;
export class SafeDiagnostic extends Error {
  constructor(code,{status,shape,stage}={}){
    super('Safe provider diagnostic');this.code=codes.has(code)?code:'UNKNOWN_ERROR';
    if(Number.isInteger(status)&&status>=100&&status<=599)this.status=status;
    if(shape!==undefined)this.shape=shape;
    if(stages.has(stage))this.stage=stage;
  }
}
const allowedShapeKeys=['root','data','body','customers','products','pagination','amount','fees','totalAmount','currency','interactionSource','processingFee','totalAmountDue','merchantId','_id','paymentLinkId'];
const allowedTypes=new Set(['null','array','missing','object','string','number','boolean','undefined','function','symbol','bigint']);
export function responseShape(value){
  const shape={root:type(value)};
  for(const key of allowedShapeKeys.filter(k=>k!=='root'))shape[key]=type(value?.[key]);
  return shape;
}
export function safeDiagnostic(error){
  if(!(error instanceof SafeDiagnostic))return {code:'UNKNOWN_ERROR'};
  const output={code:codes.has(error.code)?error.code:'UNKNOWN_ERROR'};
  if(Number.isInteger(error.status)&&error.status>=100&&error.status<=599)output.httpStatus=error.status;
  if(stages.has(error.stage))output.stage=error.stage;
  if(error.shape&&typeof error.shape==='object')output.shape=Object.fromEntries(allowedShapeKeys.filter(k=>allowedTypes.has(error.shape[k])).map(k=>[k,error.shape[k]]));
  return output;
}
export async function safeFetch(fetcher,url,options){
  try{return await fetcher(url,options);}catch(error){
    throw new SafeDiagnostic(error?.name==='TimeoutError'||error?.name==='AbortError'?'TIMEOUT':'NETWORK_ERROR');
  }
}
