
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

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

  server.registerTool(
    'get_user_profile',
    {
      description: 'Retrieves a user profile using the supplied user ID.',
      inputSchema: z.object({
        userId: z.string().min(1).max(100).describe('The ID of the user to retrieve'),
        includeEmail: z.boolean().optional().default(false),
      }),
      outputSchema: z.object({
        userId: z.string(),
        name: z.string(),
        email: z.string().optional(),
      }),

      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ userId, includeEmail }) => {
      const profile = {
        userId,
        name: 'John Doe',
        ...(includeEmail && { email: 'john@example.com' }),
      };

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(profile),
          },
        ],
        structuredContent: profile,
      };
    },
  );


  return server;
}
