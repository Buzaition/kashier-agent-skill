import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { config, configurationStatus, createSandboxSession, getSandboxSession, docs } from './core.mjs';

const reply = value => ({content:[{type:'text',text:JSON.stringify(value)}]});
const failure = message => ({isError:true,content:[{type:'text',text:message}]});
export function createServer() {
  const server = new McpServer({name:'kashier-mcp',version:'0.1.0'});
  server.registerTool('kashier_config_status',{
    description:'Report local test configuration presence without exposing credentials. No network check.',
    inputSchema:z.object({}),annotations:{readOnlyHint:true,openWorldHint:false}
  },async()=>reply(configurationStatus(config())));
  server.registerTool('kashier_api_docs',{
    description:'Get official API reference and OpenAPI links. Does not fetch or execute endpoints.',
    inputSchema:z.object({}),annotations:{readOnlyHint:true,openWorldHint:false}
  },async()=>reply({reference:docs,openapi:'https://developers.kashier.io/openapi.yaml'}));
  server.registerTool('kashier_create_sandbox_session',{
    description:'Create a synthetic test checkout only. Requires operator-enabled sandbox writes and unique mcp-test- reference. Do not retry an ambiguous failure without reconciliation.',
    inputSchema:z.object({order:z.string().regex(/^mcp-test-[A-Za-z0-9_-]{1,80}$/),amount:z.string().max(12),currency:z.enum(['EGP','USD','GBP','EUR'])}),
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:true}
  },async input=>{
    try { return reply(await createSandboxSession(config(),input)); }
    catch { return failure('Sandbox session not confirmed. Check local configuration and reconcile with Kashier before retrying.'); }
  });
  server.registerTool('kashier_get_sandbox_session',{
    description:'Read a test session status, only for the configured test merchant. Not proof of payment or fulfillment authorization.',
    inputSchema:z.object({sessionId:z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)}),
    annotations:{readOnlyHint:true,openWorldHint:true}
  },async({sessionId})=>{
    try { return reply(await getSandboxSession(config(),sessionId)); }
    catch { return failure('Sandbox lookup failed or session identity could not be verified.'); }
  });
  return server;
}
const handle = serveStdio(createServer);
process.on('SIGINT',()=>{void handle.close()});
process.on('SIGTERM',()=>{void handle.close()});
