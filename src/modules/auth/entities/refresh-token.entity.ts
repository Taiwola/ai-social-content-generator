export interface RefreshToken {
    id: string;
    family_id: string;
    token_hash: string;
    client_id: string;
    user_id: string;
    scope: string[];
    created_at: string;
    expires_at: string;
    revoked_at: string | null;
    replaced_by: string | null;
}