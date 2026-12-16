// Deliberately offline: no fetch, credentials, or execution path.
const definitions=Object.freeze({
  "payment_link": {
    "path": "/v2/payment-link",
    "ids": [
      "createPaymentLink",
      "updatePaymentLink",
      "deletePaymentLink"
    ]
  },
  "payment_page": {
    "path": "/v2/paymentPage",
    "ids": [
      "createPaymentPage",
      "updatePaymentPage",
      "deletePaymentPage"
    ]
  },
  "customer": {
    "path": "/v2/customers",
    "ids": [
      "createCustomer",
      "updateCustomer",
      "deleteCustomer"
    ]
  },
  "product": {
    "path": "/v2/products",
    "ids": [
      "createProduct",
      "updateProduct"
    ]
  },
  "category": {
    "path": "/v2/category",
    "ids": [
      "createCategory",
      "updateCategory",
      "deleteCategory"
    ]
  }
});
const actions=['create','update','delete'];
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function syntheticName(v){
  if(typeof v!=='string'||!/^mcp-test-[A-Za-z0-9_-]{1,80}$/.test(v))throw Error('Synthetic name required');
  return v;
}
function amount(v){
  if(typeof v!=='string'||!/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(v)||Number(v)<=0)throw Error('Positive decimal string required');
  return v;
}
function currency(v){
  if(!['EGP','USD','GBP','EUR'].includes(v))throw Error('Unsupported currency');
  return v;
}
function allowed(input,keys){
  if(Object.keys(input).some(k=>!keys.includes(k)))throw Error('Unexpected input field');
}
export function prepareMerchantWrite(input){
  if(!input||!Object.hasOwn(definitions,input.resource)||!actions.includes(input.action))throw Error('Unsupported resource or action');
  const {resource,action,id}=input;
  const d=definitions[resource], operationId=d.ids[actions.indexOf(action)];
  if(!operationId)throw Error('No documented operation');
  const keys=['resource','action'];
  if(action!=='create'){if(!validId(id))throw Error('Exact resource ID required');keys.push('id');}
  let body;
  if(action!=='delete'){
    keys.push('name');
    const name=syntheticName(input.name);
    switch(resource){
      case 'payment_link':{
        keys.push('amount','currency');
        const data={customer:{name:'MCP Synthetic Customer'},totalAmount:Number(amount(input.amount)),currency:currency(input.currency),description:name,isManualCapture:false,paymentType:'simple',state:'draft',isSuspendedPayment:true,extraFees:[]};
        body=action==='update'?{paymentLink:data}:data;
        break;
      }
      case 'payment_page':
        keys.push('amount','currency');
        body={pageName:name,currency:currency(input.currency),paymentObject:{isFixed:true,amount:amount(input.amount)},isPublished:false,isEmailRequired:false,isMobileRequired:false,paymentMethods:['card']};
        if(action==='create')body.type='regular';
        break;
      case 'customer':case 'category':body={name};break;
      case 'product':
        keys.push('amount');
        body={productName:name,unitPrice:Number(amount(input.amount))};
        if(action==='create'){keys.push('currency');body.currency=currency(input.currency);body.isVariant=false;}
        break;
    }
  }
  allowed(input,keys);
  return {mode:'test',kind:'offline_request_preview',executionEnabled:false,providerVerified:false,operationId,
    requestPreview:{method:action==='create'?'POST':action==='update'?'PUT':'DELETE',origin:'https://test-api.kashier.io',path:d.path+(action==='create'?'':'/'+id),authentication:'raw secret key in Authorization header',...(body?{body}:{})},
    prerequisites:['Verify resource belongs to configured test merchant and is synthetic','Verify test environment support and write permission','Obtain operator authorization outside model-controlled input','For updates verify existing resource and replacement semantics; for deletes verify dependencies','Reconcile ambiguous outcomes before retrying'],
    warning:'Offline preview only. Not sent to Kashier. No resource was created, updated, published, shared or deleted.'};
}
