import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { handleMcpRequest, allMcpTools } from '../../lib/mcp/server.js';

export const maxDuration = 30;

/**
 * MCP Server HTTP Endpoint (JSON-RPC 2.0)
 * Enforces Clerk session or Bearer MCP_API_KEY authentication.
 */
export async function POST(request) {
    try {
        let authUserId = null;
        try {
            const authObj = await auth();
            authUserId = authObj?.userId || null;
        } catch {
            authUserId = null;
        }

        const authHeader = request.headers.get('authorization') || '';
        const expectedKey = process.env.MCP_API_KEY;
        const hasValidApiKey = Boolean(expectedKey && authHeader === `Bearer ${expectedKey}`);

        if (!authUserId && !hasValidApiKey) {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id: null,
                    error: { code: -32001, message: 'Unauthorized: Sign in or provide a valid MCP_API_KEY Bearer token.' },
                },
                { status: 401 }
            );
        }

        const body = await request.json();
        const response = await handleMcpRequest(body, authUserId);
        return NextResponse.json(response);
    } catch (err) {
        return NextResponse.json(
            {
                jsonrpc: '2.0',
                id: null,
                error: { code: -32700, message: `Parse error: ${err.message}` },
            },
            { status: 400 }
        );
    }
}

/**
 * Health & Discovery GET Handler
 */
export async function GET() {
    return NextResponse.json({
        server: 'nutrisnap-clinical-mcp',
        version: '1.0.0',
        protocolVersion: '2024-11-05',
        status: 'healthy',
        authRequired: true,
        registeredToolsCount: allMcpTools.length,
        tools: allMcpTools.map((t) => ({ name: t.name, description: t.description })),
        documentation: 'https://modelcontextprotocol.io',
    });
}
