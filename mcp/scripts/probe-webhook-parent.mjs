import {config} from '../src/core.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
import {probeWebhookParent} from '../src/webhook-parent-probe.mjs';
try{if(process.argv.length!==3)throw Error('Expected one transaction ID');console.log(JSON.stringify(await probeWebhookParent(config(),process.argv[2]),null,2));}
catch(error){console.error(JSON.stringify({message:'Parent probe unavailable',...safeDiagnostic(error)}));process.exitCode=1;}
