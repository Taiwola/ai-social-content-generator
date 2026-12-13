export interface GoogleAccount {
  userId: string;
  googleAccountId: string;
  email: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scopes: string[];
}