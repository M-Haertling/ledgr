import { NextResponse, type NextRequest } from 'next/server';
import { handleMcpMessage } from '@/lib/mcp/protocol';
import { serverInfoFor, toolsFor } from '@/lib/mcp/tools';
import { resolveMcpCaller } from '@/lib/mcp/auth';

// MCP (Streamable HTTP, stateless, JSON replies) for agents such as the house chat in the life repo.
// Each agent sends its own bearer token (MCP_TOKENS) and gets the tools its scope allows; without a token the
// app's Basic auth applies and the tools are read-only. See lib/mcp and docs/data.md.
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const caller = resolveMcpCaller(req.headers.get('authorization'), process.env);
  if (!caller) {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized: unknown token' } },
      { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="accounting-mcp"' } },
    );
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 });
  }
  const reply = await handleMcpMessage(body, toolsFor(caller), serverInfoFor(caller));
  if (!reply) return new NextResponse(null, { status: 202 });
  return NextResponse.json(reply);
}

// No server-initiated stream and no sessions.
export function GET() {
  return new NextResponse('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}

export function DELETE() {
  return new NextResponse('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}
