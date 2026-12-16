import { createSession } from '../../examples/node/kashier.mjs';

export const origin = 'https://test-api.kashier.io';
export const docs = 'https://developers.kashier.io/docs/api-reference';
export function config(env = process.env) {
  return {
    mode: 'test',
    merchantId: env.KASHIER_TEST_MERCHANT_ID,
    secretKey: env.KASHIER_TEST_SECRET_KEY,
    apiKey: env.KASHIER_TEST_API_KEY,
    returnUrl: env.KASHIER_TEST_RETURN_URL,
    writes: env.KASHIER_ENABLE_SANDBOX_WRITES === 'true',
    merchantReads: env.KASHIER_ENABLE_SANDBOX_MERCHANT_READS === 'true',
    financialReads: env.KASHIER_ENABLE_SANDBOX_FINANCIAL_READS === 'true'
  };
}
function validReturn(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}
export function configurationStatus(c) {
  return { mode: 'test', productionEnabled: false,
    merchantConfigured: Boolean(c.merchantId),
    testSecretConfigured: Boolean(c.secretKey?.startsWith('ksk_test_')),
    paymentKeyConfigured: Boolean(c.apiKey),
    returnUrlConfigured: validReturn(c.returnUrl),
    sandboxWritesEnabled: c.writes === true,
    sandboxMerchantReadsEnabled: c.merchantReads === true,
    sandboxFinancialReadsEnabled: c.financialReads === true,
    networkVerified: false };
}
export async function createSandboxSession(c, input, fetcher = fetch) {
  const s = configurationStatus(c);
  if (c.mode !== 'test' || !s.sandboxWritesEnabled || !s.merchantConfigured ||
      !s.testSecretConfigured || !s.paymentKeyConfigured || !s.returnUrlConfigured)
    throw Error('Sandbox writes disabled or test configuration incomplete');
  if (typeof input.order !== 'string' || !/^mcp-test-[A-Za-z0-9_-]{1,80}$/.test(input.order))
    throw Error('Use a unique mcp-test- order reference');
  if (typeof input.amount !== 'string' || !/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(input.amount) ||
      Number(input.amount) <= 0 || !['EGP','USD','GBP','EUR'].includes(input.currency))
    throw Error('Invalid test amount or currency');
  return createSession({mode:'test', merchantId:c.merchantId, secretKey:c.secretKey,
    apiKey:c.apiKey, returnUrl:c.returnUrl}, {
    amount:input.amount, currency:input.currency, order:input.order,
    customer:{email:'mcp-test@example.com',reference:input.order}
  }, fetcher);
}
export async function getSandboxSession(c, id, fetcher = fetch) {
  if (c.mode !== 'test' || !c.merchantId || !configurationStatus(c).testSecretConfigured) throw Error('Test merchant configuration required');
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid session ID');
  const res = await fetcher(origin + '/v3/payment/sessions/' + encodeURIComponent(id) + '/payment',
    {method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:c.secretKey}});
  if (!res.ok) throw Error('Kashier session lookup failed');
  const d = (await res.json())?.data;
  if (!d || d.merchantId !== c.merchantId || d.sessionId !== id) throw Error('Session identity mismatch');
  if (typeof d.status !== 'string' || !/^[A-Z_]{1,48}$/.test(d.status)) throw Error('Unexpected session state');
  // Do not expose the complete provider document, customer data, or URLs.
  return {sessionId:id,status:d.status,mode:'test',fulfillmentVerified:false};
}
