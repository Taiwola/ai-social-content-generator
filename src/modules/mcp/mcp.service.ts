import { Injectable, OnModuleInit } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/server';
import { UsersService } from '../users/users.service';
import { z } from 'zod';
import { authContext } from '../auth/context/auth.context';
import { User } from '../users/entities/user.entity';
import { PostsService } from '../posts/posts.service';

@Injectable()
export class McpService implements OnModuleInit {
    private readonly server: McpServer;

    constructor(
        private readonly usersService: UsersService,
        private readonly postsService: PostsService
    ) {
        this.server = new McpServer({
            name: 'ai-content',
            version: '0.0.1',
        });
    }

    private registerTools(): void {

        const createPostSchema = z.object({
            title: z.string().min(1).max(150),
            content: z.string().min(1),
        });


        const updateUserProfileSchema = z.object({
            firstName: z.string().min(1).optional(),
            lastName: z.string().min(1).optional(),
        }).refine(
            (data) => data.firstName !== undefined || data.lastName !== undefined,
            {
                message: 'At least one profile field must be provided.',
            },
        );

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
                description: 'Retrieves the authenticated user profile.',
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async () => {
                const context = authContext.getStore();

                if (!context) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: 'Authentication context is unavailable.',
                            },
                        ],
                    };
                }

                if (!this.hasRequiredScope('profile:read')) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: 'Insufficient permissions. Required scope: profile:read',
                            },
                        ],
                    };
                }

                const user = await this.usersService.findById(context.userId);

                if (!user) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: 'Authenticated user no longer exists.',
                            },
                        ],
                    };
                }

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(this.serializeUserProfile(user)),
                        },
                    ],
                };
            },
        );

        this.server.registerTool(
            'update_user_profile',
            {
                description: 'Updates the authenticated user first name and last name.',
                inputSchema: updateUserProfileSchema.shape,
                annotations: {
                    readOnlyHint: false,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async ({ firstName, lastName }) => {
                const context = authContext.getStore();

                if (!context) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: 'Authentication context is unavailable.',
                            },
                        ],
                    };
                }

                if (!this.hasRequiredScope('profile:write')) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: 'Insufficient permissions. Required scope: profile:write',
                            },
                        ],
                    };
                }

                const user = await this.usersService.findById(context.userId);

                if (!user) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: 'Authenticated user no longer exists.',
                            },
                        ],
                    };
                }

                const updatedUser = await this.usersService.update(user, {
                    firstName,
                    lastName,
                });

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(this.serializeUserProfile(updatedUser)),
                        },
                    ],
                };
            }
        );


        this.server.registerTool(
            'create_post',
            {
                description: 'Creates a post for the authenticated user.',
                inputSchema: createPostSchema.shape,
                annotations: {
                    readOnlyHint: false,
                    destructiveHint: false,
                    idempotentHint: false,
                    openWorldHint: false,
                },
            },
            async ({ title, content }) => {
                const context = authContext.getStore();

                if (!context) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: 'Authentication context is unavailable.',
                            },
                        ],
                    };
                }

                const post = await this.postsService.create({
                    title,
                    content,
                    userId: context.userId,
                });

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify({
                                id: post.id,
                                title: post.title,
                                content: post.content,
                                userId: post.userId,
                            }),
                        },
                    ],
                };
            },
        );
        
    }


    private serializeUserProfile(user: User) {
        return {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
        };
    }


    private hasRequiredScope(requiredScope: string): boolean {
        const context = authContext.getStore();

        if (!context) {
            return false;
        }

        if (!context.clientId) {
            return true;
        }

        return context.scope?.includes(requiredScope) ?? false;
    }

    getServer(): McpServer {
        return this.server;
    }


    onModuleInit() {
        this.registerTools();
    }
}