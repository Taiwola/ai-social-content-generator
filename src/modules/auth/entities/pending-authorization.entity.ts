export interface PendingAuthorization {
    id: string;
    user_id: string;
    client_id: string;
    redirect_uri: string;
    scope: string[];
    resource: string;
    state: string;
    code_challenge: string;
    code_challenge_method: 'S256';
    created_at: string;
    expires_at: string;
    status: 'pending' | 'approved' | 'denied';
    decided_at: string | null;
}