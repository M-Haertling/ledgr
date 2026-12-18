import { NextResponse, type NextRequest } from 'next/server';
import { handleMcpMessage } from '@/lib/mcp/protocol';
import { SERVER_INFO, TOOLS } from '@/lib/mcp/tools';

// MCP (Streamable HTTP, stateless, JSON replies) for agents such as the house chat in the life repo.
// Behind the same Basic auth as the rest of the app (proxy.ts). Read-only; see lib/mcp and docs/data.md.
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 });
  }
  const reply = await handleMcpMessage(body, TOOLS, SERVER_INFO);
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
