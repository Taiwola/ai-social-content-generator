import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import type { AuthorizationCode } from '../entities/auth.entity';
import { OAuthAuthorizationCode } from '../entities/oauth-authorization-code.entity';
import type { PendingAuthorization } from '../entities/pending-authorization.entity';
import { OAuthPendingAuthorization } from '../entities/oauth-pending-authorization.entity';
import type { RefreshToken } from '../entities/refresh-token.entity';
import { OAuthRefreshToken } from '../entities/oauth-refresh-token.entity';
import type { AuthorizationCodeStorage } from '../../../services/jsonStorageService/authorization-code-storage.interface';
import type { PendingAuthorizationStorage } from '../../../services/jsonStorageService/pending-authorization-storage.interface';
import type { RefreshTokenStorage } from '../../../services/jsonStorageService/refresh-token-storage.interface';

const STORAGE_LOCK_ID = 7192451;

@Injectable()
export class TypeOrmAuthorizationCodeStorageService
  implements AuthorizationCodeStorage
{
  constructor(
    @InjectRepository(OAuthAuthorizationCode)
    private readonly repository: Repository<OAuthAuthorizationCode>,
  ) {}

  async updateAuthorizationCodes<Result>(
    update: (records: AuthorizationCode[]) => Result | Promise<Result>,
  ): Promise<Result> {
    return this.repository.manager.transaction(async (manager) => {
      await lockStorage(manager);
      const repository = manager.getRepository(OAuthAuthorizationCode);
      const entities = await repository.find();
      const records = entities.map(toAuthorizationCode);
      const result = await update(records);
      const remainingIds = new Set(records.map((record) => record.id));
      const removedIds = entities
        .filter((entity) => !remainingIds.has(entity.id))
        .map(({ id }) => id);

      if (removedIds.length > 0) {
        await repository.delete(removedIds);
      }
      await repository.save(records.map(toAuthorizationCodeEntity));
      return result;
    });
  }
}

@Injectable()
export class TypeOrmPendingAuthorizationStorageService
  implements PendingAuthorizationStorage
{
  constructor(
    @InjectRepository(OAuthPendingAuthorization)
    private readonly repository: Repository<OAuthPendingAuthorization>,
  ) {}

  async create(record: PendingAuthorization): Promise<void> {
    await this.repository.save(toPendingAuthorizationEntity(record));
  }

  async findByIdAndUserId(
    id: string,
    userId: string,
  ): Promise<PendingAuthorization | null> {
    const record = await this.repository.findOneBy({ id, user_id: userId });
    return record ? toPendingAuthorization(record) : null;
  }

  async updateByIdAndUserId<Result>(
    id: string,
    userId: string,
    update: (record: PendingAuthorization) => Result | Promise<Result>,
  ): Promise<Result | null> {
    return this.repository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(OAuthPendingAuthorization);
      const entity = await repository
        .createQueryBuilder('authorization')
        .setLock('pessimistic_write')
        .where('authorization.id = :id', { id })
        .andWhere('authorization.user_id = :userId', { userId })
        .getOne();

      if (!entity) {
        return null;
      }

      const record = toPendingAuthorization(entity);
      const result = await update(record);
      await repository.save(toPendingAuthorizationEntity(record));
      return result;
    });
  }
}

@Injectable()
export class TypeOrmRefreshTokenStorageService implements RefreshTokenStorage {
  constructor(
    @InjectRepository(OAuthRefreshToken)
    private readonly repository: Repository<OAuthRefreshToken>,
  ) {}

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshToken | null> {
    const token = await this.repository.findOneBy({ token_hash: tokenHash });
    return token ? toRefreshToken(token) : null;
  }

  async updateRefreshTokens<Result>(
    update: (records: RefreshToken[]) => Result | Promise<Result>,
  ): Promise<Result> {
    return this.repository.manager.transaction(async (manager) => {
      await lockStorage(manager);
      const repository = manager.getRepository(OAuthRefreshToken);
      const entities = await repository.find();
      const records = entities.map(toRefreshToken);
      const result = await update(records);
      const remainingIds = new Set(records.map((record) => record.id));
      const removedIds = entities
        .filter((entity) => !remainingIds.has(entity.id))
        .map(({ id }) => id);

      if (removedIds.length > 0) {
        await repository.delete(removedIds);
      }
      await repository.save(records.map(toRefreshTokenEntity));
      return result;
    });
  }

  async revokeRefreshToken(
    tokenHash: string,
    clientId: string,
  ): Promise<boolean> {
    return this.updateRefreshTokens((records) => {
      const token = records.find(
        (record) =>
          record.token_hash === tokenHash && record.client_id === clientId,
      );
      if (!token || token.revoked_at) {
        return false;
      }
      token.revoked_at = new Date().toISOString();
      return true;
    });
  }

  async rotateRefreshToken(
    tokenHash: string,
    clientId: string,
    replacement: RefreshToken,
  ): Promise<boolean> {
    return this.updateRefreshTokens((records) => {
      const token = records.find(
        (record) =>
          record.token_hash === tokenHash && record.client_id === clientId,
      );
      const now = Date.now();
      if (
        !token ||
        token.revoked_at ||
        !Number.isFinite(Date.parse(token.expires_at)) ||
        Date.parse(token.expires_at) <= now ||
        records.some(
          (record) =>
            record.id === replacement.id ||
            record.token_hash === replacement.token_hash,
        ) ||
        replacement.family_id !== token.family_id ||
        replacement.id === token.id
      ) {
        return false;
      }

      token.revoked_at = new Date(now).toISOString();
      token.replaced_by = replacement.id;
      records.push(replacement);
      return true;
    });
  }

  async revokeTokenFamily(familyId: string): Promise<number> {
    return this.updateRefreshTokens((records) => {
      let count = 0;
      const revokedAt = new Date().toISOString();
      for (const token of records) {
        if (token.family_id === familyId && !token.revoked_at) {
          token.revoked_at = revokedAt;
          count++;
        }
      }
      return count;
    });
  }
}

async function lockStorage(manager: EntityManager): Promise<void> {
  await manager.query('SELECT pg_advisory_xact_lock($1)', [STORAGE_LOCK_ID]);
}

function toAuthorizationCode(
  entity: OAuthAuthorizationCode,
): AuthorizationCode {
  return {
    ...entity,
    expires_at: entity.expires_at.toISOString(),
    used_at: entity.used_at?.toISOString() ?? null,
  };
}

function toAuthorizationCodeEntity(
  record: AuthorizationCode,
): OAuthAuthorizationCode {
  return {
    ...record,
    expires_at: new Date(record.expires_at),
    used_at: record.used_at ? new Date(record.used_at) : null,
  };
}

function toPendingAuthorization(
  entity: OAuthPendingAuthorization,
): PendingAuthorization {
  return {
    ...entity,
    created_at: entity.created_at.toISOString(),
    expires_at: entity.expires_at.toISOString(),
    decided_at: entity.decided_at?.toISOString() ?? null,
  };
}

function toPendingAuthorizationEntity(
  record: PendingAuthorization,
): OAuthPendingAuthorization {
  return {
    ...record,
    created_at: new Date(record.created_at),
    expires_at: new Date(record.expires_at),
    decided_at: record.decided_at ? new Date(record.decided_at) : null,
  };
}

function toRefreshToken(entity: OAuthRefreshToken): RefreshToken {
  return {
    ...entity,
    created_at: entity.created_at.toISOString(),
    expires_at: entity.expires_at.toISOString(),
    revoked_at: entity.revoked_at?.toISOString(),
    replaced_by: entity.replaced_by,
  };
}

function toRefreshTokenEntity(record: RefreshToken): OAuthRefreshToken {
  return {
    ...record,
    created_at: new Date(record.created_at),
    expires_at: new Date(record.expires_at),
    revoked_at: record.revoked_at ? new Date(record.revoked_at) : undefined,
    replaced_by: record.replaced_by,
  };
}
