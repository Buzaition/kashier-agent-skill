// Local operator-only acceptance runner. All calls are GET. No record contents or keys printed.
import {config} from '../src/core.mjs';
import {runReadAcceptance} from '../src/read-acceptance.mjs';
import {safeDiagnostic} from '../src/diagnostics.mjs';
try{
 const result=await runReadAcceptance(config());
 console.log(JSON.stringify(result,null,2));
 if(result.results.some(r=>!r.ok)||result.feeObservations.some(r=>!r.ok))process.exitCode=1;
}catch(error){console.error(JSON.stringify(safeDiagnostic(error)));process.exitCode=1;}
