import type { AccessToken } from '../../modules/auth/entities/token.entity';

export interface AccessTokenStorage {
  findAccessTokenByHash(tokenHash: string): Promise<AccessToken | null>;

  createAccessToken(
    accessToken: Omit<AccessToken, 'id' | 'issued_at'>,
  ): Promise<AccessToken>;

  revokeTokenFamily(familyId: string): Promise<boolean>;

  revokeAccessToken(
    tokenHash: string,
    clientId: string,
  ): Promise<boolean>;
}

export const ACCESS_TOKEN_STORAGE = Symbol('ACCESS_TOKEN_STORAGE');