// Local operator-only probe. No raw payload, header, credential or arbitrary values printed.
import {config} from '../src/core.mjs';
import {probeWebhookCatalog} from '../src/webhook-probe.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
try{
 console.log(JSON.stringify(await probeWebhookCatalog(config()),null,2));
}catch(error){console.error(JSON.stringify(safeDiagnostic(error)));process.exitCode=1;}
