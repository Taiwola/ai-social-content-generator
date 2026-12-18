import { createMcpHandler } from '@modelcontextprotocol/server';
import { McpService } from './mcp.service';

export function createMcpHttpHandler(mcpService: McpService) {
  return createMcpHandler(() => mcpService.createServer());
}