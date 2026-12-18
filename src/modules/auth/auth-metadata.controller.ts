import { Controller, Get } from '@nestjs/common';

@Controller('.well-known/oauth-authorization-server')
export class AuthMetadataController {

    @Get()
    getAuthorizationServerMetadata() {
        return {
            issuer: process.env.OAUTH_ISSUER_URL,
            authorization_endpoint: `${process.env.OAUTH_ISSUER_URL}/auth/oauth/authorize`,
            token_endpoint: `${process.env.OAUTH_ISSUER_URL}/auth/oauth/token`,
            revocation_endpoint: `${process.env.OAUTH_ISSUER_URL}/auth/oauth/revoke`,
            response_types_supported: ['code'],
            grant_types_supported: [
                'authorization_code',
                'refresh_token',
            ],
            code_challenge_methods_supported: ['S256'],
            token_endpoint_auth_methods_supported: ['none'],
            scopes_supported: ['profile:read', 'profile:write'],
        };
    }
}