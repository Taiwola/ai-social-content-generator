import type { RefreshToken } from '../../modules/auth/entities/refresh-token.entity';

export interface RefreshTokenStorage {
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshToken | null>;
  updateRefreshTokens<Result>(
    update: (records: RefreshToken[]) => Result | Promise<Result>,
  ): Promise<Result>;
  revokeRefreshToken(tokenHash: string, clientId: string): Promise<boolean>;
  rotateRefreshToken(tokenHash: string, clientId: string,  replacement: RefreshToken): Promise<boolean>;
  revokeTokenFamily(familyId: string): Promise<number>;
}

export const REFRESH_TOKEN_STORAGE = Symbol('REFRESH_TOKEN_STORAGE');
