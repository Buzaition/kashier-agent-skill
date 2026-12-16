// Local operator-only category response shape inspection. No record values are printed.
import {config,configurationStatus} from '../src/core.mjs';
import {getJson} from '../src/reads.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
const c=config(),s=configurationStatus(c);
const type=v=>v===null?'null':Array.isArray(v)?'array':typeof v;
const allowed=new Set(['data','body','categories','items','records','results','list','docs','pagination','total','totalCategories','totalCount','count','page','limit','pages','totalPages','hasNextPage','hasPrevPage','nextPage','prevPage','message','status','success','category','categoryList','categoryData','categoryItems']);
function shape(v,depth=0){
 if(Array.isArray(v))return {type:'array',length:v.length};
 if(!v||typeof v!=='object')return {type:type(v)};
 if(depth>=3)return {type:'object'};
 const entries=Object.keys(v);
 const fields=Object.fromEntries(entries.filter(k=>allowed.has(k)).map(k=>[k,shape(v[k],depth+1)]));
 // Unknown field names can themselves contain private data. Report types/count only.
 const unknown=entries.filter(k=>!allowed.has(k));
 const unknownTypes={};
 for(const k of unknown)unknownTypes[type(v[k])]=(unknownTypes[type(v[k])]??0)+1;
 return {type:'object',fields,unknownFieldCount:unknown.length,unknownTypes};
}
if(c.mode!=='test'||!s.merchantConfigured||!s.testSecretConfigured||!s.sandboxMerchantReadsEnabled){
 console.error('Test credentials and merchant read opt-in required.');process.exitCode=1;
}else{
 try{
  const d=await getJson('/v2/category?page=1&limit=20&sortBy=name',c.secretKey,fetch);
  console.log(JSON.stringify({mode:'test',resource:'categories',shape:shape(d),recordValuesOmitted:true},null,2));
 }catch(error){console.error(JSON.stringify(safeDiagnostic(error)));process.exitCode=1;}
}
