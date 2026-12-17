import {configurationStatus} from './core.mjs';
import {getJson} from './reads.mjs';
import {SafeDiagnostic,responseShape} from './diagnostics.mjs';

const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const type=v=>v===null?'null':Array.isArray(v)?'array':typeof v;
// Only documented/public event literals may be echoed. Never print arbitrary values.
const literals=new Set(['pay','authorize','capture','refund','void','reversal','INITIATED','IN_TRANSIT','TRANSFERRED','FAILED','transaction','transfer']);
const knownFields=new Set(['value','label','resource','event','eventType','eventName','eventValue','type','name','key','code','id','_id','title','description','category','group','operation','status','nameEn','nameAr','labelEn','labelAr','en','ar','eventCode','eventLabel','resourceType','eventKey','displayName','enabled','isActive']);
const literalFields=new Set(['value','resource','event','eventType','eventName','eventValue','type','name','key','code','category','group','operation','status','eventCode','resourceType','eventKey']);
function describe(v,depth=0){
 if(!object(v))return {type:type(v)};
 const fields=Object.create(null);let unknown=0;
 for(const k of Object.keys(v)){
   if(!knownFields.has(k)){unknown++;continue;}
   const x=v[k],field={type:type(x)};
   if(literalFields.has(k)&&typeof x==='string'&&literals.has(x))field.publicLiteral=x;
   if(object(x)&&depth<1)field.fields=describe(x,depth+1).fields;
   fields[k]=field;
 }
 return {type:'object',fields,unknownFieldCount:unknown};
}
export function describeWebhookCatalog(raw){
 const envelope=Array.isArray(raw)?'root':object(raw)&&raw.data===undefined&&Array.isArray(raw.body)?'body':null;
 if(!envelope)throw new SafeDiagnostic('RESPONSE_SHAPE',{shape:responseShape(raw)});
 const rows=envelope==='root'?raw:raw.body;
 if(rows.length>100)throw new SafeDiagnostic('PAGE_LIMIT');
 return {envelope,recordCount:rows.length,samples:rows.slice(0,12).map(r=>describe(r)),samplesTruncated:rows.length>12,arbitraryValuesOmitted:true};
}
export async function probeWebhookCatalog(c,fetcher=fetch){
 const s=configurationStatus(c);
 if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled)throw new SafeDiagnostic('CONFIG_REQUIRED');
 const raw=await getJson('/v2/webhooks/events',c.secretKey,fetcher);
 return {mode:'test',resource:'webhook_events',...describeWebhookCatalog(raw),financialExecutionEnabled:false};
}
