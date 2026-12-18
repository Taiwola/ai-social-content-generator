export interface AuthorizationCode {
  id: string;
  code_hash: string;
  client_id: string;
  user_id: string;
  resource: string
  code_challenge: string;
  code_challenge_method: 'S256';
  redirect_uri: string;
  scope: string[];
  expires_at: string;
  used_at: string | null;
}
