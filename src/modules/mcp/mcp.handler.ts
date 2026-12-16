
import { createMcpHandler } from '@modelcontextprotocol/server';
import { createMcpServer } from './mcp.server';

export const mcpHandler = createMcpHandler(() => createMcpServer());
