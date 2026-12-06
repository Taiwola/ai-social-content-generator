import type { PendingAuthorization } from '../../modules/auth/entities/pending-authorization.entity';

export interface PendingAuthorizationStorage {
  create(record: PendingAuthorization): Promise<void>;

  findByIdAndUserId(
    id: string,
    userId: string,
  ): Promise<PendingAuthorization | null>;

  updateByIdAndUserId<Result>(
    id: string,
    userId: string,
    update: (
      record: PendingAuthorization,
    ) => Result | Promise<Result>,
  ): Promise<Result | null>;
}

export const PENDING_AUTHORIZATION_STORAGE = Symbol(
  'PENDING_AUTHORIZATION_STORAGE',
);
