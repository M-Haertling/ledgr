/**
 * A minimal, stateless MCP server over Streamable HTTP (JSON responses, no SSE stream, no sessions).
 * Pure: the route hands it the parsed request body and the tools; it returns the JSON-RPC reply, or null
 * for a notification (the route answers 202). See https://modelcontextprotocol.io/specification.
 */

export type McpTool = {
  name: string;
  description: string;
  /** JSON Schema for the arguments (type: object). */
  inputSchema: Record<string, unknown>;
  /** Returns the text the agent sees; throw to report a tool error (the message is shown to the agent). */
  run: (args: Record<string, unknown>) => Promise<string>;
};

export type McpServerInfo = { name: string; version: string; instructions?: string };

type JsonRpcId = string | number | null;
type JsonRpcReply =
  | { jsonrpc: '2.0'; id: JsonRpcId; result: unknown }
  | { jsonrpc: '2.0'; id: JsonRpcId; error: { code: number; message: string } };

export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

const error = (id: JsonRpcId, code: number, message: string): JsonRpcReply => ({ jsonrpc: '2.0', id, error: { code, message } });

export async function handleMcpMessage(msg: unknown, tools: McpTool[], info: McpServerInfo): Promise<JsonRpcReply | null> {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || (msg as { jsonrpc?: unknown }).jsonrpc !== '2.0') {
    return error(null, -32600, 'Invalid request: expected one JSON-RPC 2.0 message');
  }
  const { id, method, params } = msg as { id?: JsonRpcId; method?: unknown; params?: Record<string, unknown> };
  if (typeof method !== 'string') return error(id ?? null, -32600, 'Invalid request: no method');
  // A notification (no id) never gets a reply: notifications/initialized, cancelled, ...
  if (id === undefined) return null;

  const ok = (result: unknown): JsonRpcReply => ({ jsonrpc: '2.0', id, result });
  switch (method) {
    case 'initialize': {
      const asked = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '';
      return ok({
        protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.includes(asked) ? asked : LATEST_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: info.name, version: info.version },
        ...(info.instructions && { instructions: info.instructions }),
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === params?.name);
      if (!tool) return error(id, -32602, `Unknown tool: ${String(params?.name)}`);
      const args = params?.arguments && typeof params.arguments === 'object' ? (params.arguments as Record<string, unknown>) : {};
      try {
        return ok({ content: [{ type: 'text', text: await tool.run(args) }] });
      } catch (e) {
        // Tool failures go back as a result the agent can read and correct, not a protocol error.
        return ok({ content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true });
      }
    }
    default:
      return error(id, -32601, `Method not found: ${method}`);
  }
}
