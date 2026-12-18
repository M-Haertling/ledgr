import { describe, it, expect } from 'vitest';
import { handleMcpMessage, LATEST_PROTOCOL_VERSION, type McpTool } from '@/lib/mcp/protocol';

const tools: McpTool[] = [
  { name: 'echo', description: 'Echoes', inputSchema: { type: 'object' }, run: async (a) => `got ${a.x}` },
  { name: 'boom', description: 'Fails', inputSchema: { type: 'object' }, run: async () => { throw new Error('nope'); } },
];
const info = { name: 'test', version: '1', instructions: 'Be nice' };
const call = (msg: unknown) => handleMcpMessage(msg, tools, info);

describe('handleMcpMessage', () => {
  it('initializes with the asked version when supported, else the latest', async () => {
    const r = await call({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
    expect(r).toMatchObject({ id: 1, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'test' }, instructions: 'Be nice', capabilities: { tools: {} } } });
    const old = await call({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2020-01-01' } });
    expect(old).toMatchObject({ result: { protocolVersion: LATEST_PROTOCOL_VERSION } });
  });

  it('never replies to notifications', async () => {
    expect(await call({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
  });

  it('lists tools without their run functions', async () => {
    const r = await call({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    expect(r).toEqual({ jsonrpc: '2.0', id: 3, result: { tools: [
      { name: 'echo', description: 'Echoes', inputSchema: { type: 'object' } },
      { name: 'boom', description: 'Fails', inputSchema: { type: 'object' } },
    ] } });
  });

  it('calls a tool, and reports a tool failure as an error result', async () => {
    expect(await call({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'echo', arguments: { x: 7 } } }))
      .toEqual({ jsonrpc: '2.0', id: 4, result: { content: [{ type: 'text', text: 'got 7' }] } });
    expect(await call({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'boom' } }))
      .toEqual({ jsonrpc: '2.0', id: 5, result: { content: [{ type: 'text', text: 'nope' }], isError: true } });
  });

  it('answers unknown tools, unknown methods and bad messages with JSON-RPC errors', async () => {
    expect(await call({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'nope' } })).toMatchObject({ error: { code: -32602 } });
    expect(await call({ jsonrpc: '2.0', id: 7, method: 'resources/list' })).toMatchObject({ error: { code: -32601 } });
    expect(await call([{ jsonrpc: '2.0', id: 8, method: 'ping' }])).toMatchObject({ id: null, error: { code: -32600 } });
    expect(await call({ id: 9, method: 'ping' })).toMatchObject({ error: { code: -32600 } });
  });

  it('answers ping', async () => {
    expect(await call({ jsonrpc: '2.0', id: 'a', method: 'ping' })).toEqual({ jsonrpc: '2.0', id: 'a', result: {} });
  });
});
