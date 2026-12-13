import type { AccessToken } from '../../modules/auth/entities/token.entity';

export interface AccessTokenStorage {
  findAccessTokenByHash(tokenHash: string): Promise<AccessToken | null>;
  updateAccessTokens<Result>(
    update: (records: AccessToken[]) => Result | Promise<Result>,
  ): Promise<Result>;
  revokeAccessToken(tokenHash: string, clientId: string): Promise<boolean>;
}

export const ACCESS_TOKEN_STORAGE = Symbol('ACCESS_TOKEN_STORAGE');
