
import { McpServer } from '@modelcontextprotocol/server';

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'ai-content',
    version: '0.0.1',
  });

  server.registerTool(
    'get_application_info',
    {
      description: 'Returns basic information about the AI Content application.',
    },
    async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            name: 'AI Content',
            version: '0.0.1',
            description: 'An AI-powered social content generation application.',
          }),
        },
      ],
    }),
  );

  return server;
}
