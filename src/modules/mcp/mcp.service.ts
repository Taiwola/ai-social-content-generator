import { Injectable, OnModuleInit } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/server';
import { UsersService } from '../users/users.service';
import { z } from 'zod';

@Injectable()
export class McpService implements OnModuleInit {
    private readonly server: McpServer;

    constructor(private readonly usersService: UsersService) {
        this.server = new McpServer({
            name: 'ai-content',
            version: '0.0.1',
        });
    }

    private registerTools(): void {
        this.server.registerTool(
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

        this.server.registerTool(
            'get_user_profile',
            {
                description: 'Retrieves a user profile using the supplied user ID.',
                inputSchema: z.object({
                    userId: z.string()
                        .regex(/^\d+$/, 'User ID must contain only digits')
                        .max(100),
                }),
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async ({ userId }) => {
                const user = this.usersService.findOne(Number(userId));

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(user),
                        },
                    ],
                };
            },
        );
    }

    getServer(): McpServer {
        return this.server;
    }


    onModuleInit() {
        this.registerTools();
    }
}