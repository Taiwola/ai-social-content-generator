export interface OAuthClient {
    client_id: string
    client_name: string
    client_type: 'public' | 'confedential'
    redirect_uris: string[]
    allowed_scopes: string[]
    is_active: boolean
}