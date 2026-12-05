import type { AuthorizationCode } from '../../modules/auth/entities/auth.entity';

export interface AuthorizationCodeStorage {
  updateAuthorizationCodes<Result>(
    update: (
      records: AuthorizationCode[],
    ) => Result | Promise<Result>,
  ): Promise<Result>;
}

export const AUTHORIZATION_CODE_STORAGE = Symbol(
  'AUTHORIZATION_CODE_STORAGE',
);
