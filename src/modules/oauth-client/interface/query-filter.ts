import type { OAuthClient } from '../entities/oauth-client.entity';

export type OAuthClientQueryFilter = Partial<
    Pick<
        OAuthClient,
        'client_id' | 'client_name' | 'client_type' | 'is_active'
    >
>;