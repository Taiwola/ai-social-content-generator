import { Injectable } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/server';
import { UsersService } from '../users/users.service';
import { z } from 'zod';
import { authContext } from '../auth/context/auth.context';
import { User } from '../users/entities/user.entity';
import { PostsService } from '../posts/posts.service';
import { Post } from '../posts/entities/post.entity';

@Injectable()
export class McpService {

    constructor(
        private readonly usersService: UsersService,
        private readonly postsService: PostsService
    ) { }

    private registerTools(server: McpServer): void {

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

        const updatePostSchema = z.object({
            postId: z.string().uuid(),
            title: z.string().min(1).max(150).optional(),
            content: z.string().min(1).optional(),
        }).refine(
            (data) => data.title !== undefined || data.content !== undefined,
            {
                message: 'At least one field (title or content) must be provided',
            },
        );

        const deletePostSchema = z.object({
            postId: z.string().uuid(),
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

        server.registerTool(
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


        server.registerTool(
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

                this.notifyPostsResourceChanged();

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

        server.registerTool(
            'get_user_posts',
            {
                description: 'Retrieves all posts belonging to the authenticated user.',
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

                const [posts, total] = await this.postsService.find({
                    userId: context.userId,
                });

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify({
                                total,
                                posts,
                            }),
                        },
                    ],
                };
            },
        );


        server.registerTool(
            'update_post',
            {
                description: 'Updates an existing post belonging to the authenticated user.',
                inputSchema: updatePostSchema.shape,
            },
            async ({ postId, title, content }) => {
                const context = authContext.getStore();

                if (!context) {
                    throw new Error('Unauthenticated');
                }

                const post = await this.postsService.findOne({
                    id: postId,
                    userId: context.userId,
                });

                if (!post) {
                    throw new Error('Post not found');
                }

                const updatedPost = await this.postsService.update(post, {
                    postId,
                    title,
                    content,
                });

                if (!updatedPost) {
                    throw new Error('Unable to update post');
                }

                this.notifyPostsResourceChanged();

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(this.serializePost(updatedPost)),
                        },
                    ],
                };
            },
        );


        server.registerTool(
            'delete_post',
            {
                description: 'Deletes a post belonging to the authenticated user.',
                inputSchema: deletePostSchema.shape,
            },
            async ({ postId }) => {
                const context = authContext.getStore();

                if (!context) {
                    throw new Error('Unauthenticated');
                }

                const deletedCount = await this.postsService.remove({
                    id: postId,
                    userId: context.userId,
                });

                if (deletedCount === 0) {
                    throw new Error('Post not found');
                }

                this.notifyPostsResourceChanged();

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify({
                                message: 'Post deleted successfully',
                                postId,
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

    private serializePost(post: Post) {
        return {
            id: post.id,
            title: post.title,
            content: post.content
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


    private postsResourceNotifier?: () => void;

    setPostsResourceNotifier(notifier: () => void): void {
        this.postsResourceNotifier = notifier;
    }

    private notifyPostsResourceChanged(): void {
        this.postsResourceNotifier?.();
    }


    createServer(): McpServer {
        const server = new McpServer(
            {
                name: 'ai-content',
                version: '0.0.1',
            },
            {
                capabilities: {
                    resources: {
                        subscribe: true,
                    },
                },
            },
        );

        this.registerTools(server);

        server.registerResource(
            'user-profile',
            'user://profile',
            {
                description: 'The authenticated user profile.',
                mimeType: 'application/json',
            },
            async (uri) => {
                const context = authContext.getStore();

                if (!context) {
                    throw new Error('Unauthenticated');
                }

                const user = await this.usersService.findById(context.userId);

                if (!user) {
                    throw new Error('User not found');
                }

                return {
                    contents: [
                        {
                            uri: uri.href,
                            mimeType: 'application/json',
                            text: JSON.stringify(this.serializeUserProfile(user)),
                        },
                    ],
                };
            },
        );
        server.registerResource(
            'user-posts',
            'user://posts',
            {
                description: 'The authenticated user posts.',
                mimeType: 'application/json',
            },
            async (uri) => {
                const context = authContext.getStore();

                if (!context) {
                    throw new Error('Unauthenticated');
                }

                const [posts] = await this.postsService.find({
                    userId: context.userId,
                });

                return {
                    contents: [
                        {
                            uri: uri.href,
                            mimeType: 'application/json',
                            text: JSON.stringify(posts.map(this.serializePost)),
                        },
                    ],
                };
            },
        );

        server.registerPrompt(
            'generate_social_post',
            {
                title: 'Generate Social Media Post',
                description: 'Generate a social media post based on a topic and tone.',
                argsSchema: {
                    topic: z.string().min(1),
                    tone: z.string().min(1),
                },
            },
            ({ topic, tone }) => ({
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Create a social media post about "${topic}" using a ${tone} tone. Make it engaging, clear, and suitable for social media.`,
                        },
                    },
                ],
            }),
        );

        return server
    }
}