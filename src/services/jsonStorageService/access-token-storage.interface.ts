import type { AccessToken } from '../../modules/auth/entities/token.entity';

export interface AccessTokenStorage {
  updateAccessTokens<Result>(
    update: (records: AccessToken[]) => Result | Promise<Result>,
  ): Promise<Result>;
}

export const ACCESS_TOKEN_STORAGE = Symbol('ACCESS_TOKEN_STORAGE');
