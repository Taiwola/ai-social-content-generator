export interface OAuthClientQueryFilter {
    client_id: string;
    client_name: string;
    client_type: 'public' | 'confidential';
    redirect_uris: string;
    allowed_scopes: string;
    is_active: boolean;
}