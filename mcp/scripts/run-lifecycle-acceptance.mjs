import {config} from '../src/core.mjs';
import {runLifecycleAcceptance} from '../src/lifecycle-acceptance.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
try{console.log(JSON.stringify(await runLifecycleAcceptance(config()),null,2));}
catch(error){console.error(JSON.stringify({message:'Lifecycle acceptance unavailable',...safeDiagnostic(error)}));process.exitCode=1;}
