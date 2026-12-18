import { Controller, Get } from '@nestjs/common';

@Controller('.well-known/oauth-protected-resource')
export class McpController {

    @Get('mcp')
    getProtectedResourceMetadata() {
        return {
            resource: process.env.MCP_RESOURCE_URL,
            authorization_servers: [
                process.env.OAUTH_ISSUER_URL,
            ],
            scopes_supported: [
                'profile:read',
                'profile:write',
            ],
            bearer_methods_supported: ['header'],
        };
    }
}