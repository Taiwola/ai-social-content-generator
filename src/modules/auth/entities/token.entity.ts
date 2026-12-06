export interface AccessToken {
  id: string;
  token_hash: string;
  client_id: string;
  user_id: string;
  scope: string[];
  issued_at: string;
  expires_at: string;
  revoked_at: string | null;
}