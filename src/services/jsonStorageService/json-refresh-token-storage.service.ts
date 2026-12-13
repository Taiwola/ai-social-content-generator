import { Injectable } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import type { RefreshToken } from '../../modules/auth/entities/refresh-token.entity';
import type { RefreshTokenStorage } from './refresh-token-storage.interface';

@Injectable()
export class JsonRefreshTokenStorageService implements RefreshTokenStorage {
  private storageQueue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async findRefreshTokenByHash(
    tokenHash: string,
  ): Promise<RefreshToken | null> {
    return this.withStorageLock(async () => {
      const records = await this.readRefreshTokens();
      return records.find((record) => record.token_hash === tokenHash) ?? null;
    });
  }

  async updateRefreshTokens<Result>(
    update: (records: RefreshToken[]) => Result | Promise<Result>,
  ): Promise<Result> {
    return this.withStorageLock(async () => {
      const records = await this.readRefreshTokens();
      const result = await update(records);

      await mkdir(dirname(this.filePath), { recursive: true });
      await writeFile(this.filePath, JSON.stringify(records, null, 2), 'utf8');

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

      if (!token || token.revoked_at !== null) {
        return false;
      }

      token.revoked_at = new Date().toISOString();
      return true;
    });
  }

  async RefreshTokenStorage(
    tokenHash: string,
    clientId: string,
    replacedBy: string | null,
  ): Promise<boolean> {
    return this.updateRefreshTokens((records) => {
      // Find the token that matches the provided tokenHash and clientId, and is not expired
      const token = records.find(
        (record) =>
          record.token_hash === tokenHash && record.client_id === clientId && record.expires_at > new Date().toISOString()
      );
      if (token) {
        token.revoked_at = new Date().toISOString();
        token.replaced_by = replacedBy;
        return true;
      }
      return false;
    });
  }

  private async readRefreshTokens(): Promise<RefreshToken[]> {
    let contents: string;

    try {
      contents = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return [];
      }

      throw error;
    }

    const parsed: unknown = JSON.parse(contents);
    if (
      !Array.isArray(parsed) ||
      parsed.some((record) => !this.isRefreshToken(record))
    ) {
      throw new Error(
        `JSON storage file "${basename(this.filePath)}" has an invalid format`,
      );
    }

    return parsed as RefreshToken[];
  }

  private isRefreshToken(value: unknown): value is RefreshToken {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return false;
    }

    const record = value as Partial<RefreshToken>;
    return (
      typeof record.id === 'string' &&
      typeof record.family_id === 'string' &&
      record.family_id.trim().length > 0 &&
      typeof record.token_hash === 'string' &&
      typeof record.client_id === 'string' &&
      typeof record.user_id === 'string' &&
      Array.isArray(record.scope) &&
      record.scope.every((scope) => typeof scope === 'string') &&
      typeof record.created_at === 'string' &&
      Number.isFinite(Date.parse(record.created_at)) &&
      typeof record.expires_at === 'string' &&
      Number.isFinite(Date.parse(record.expires_at)) &&
      (record.revoked_at === null ||
        (typeof record.revoked_at === 'string' &&
          Number.isFinite(Date.parse(record.revoked_at)))) &&
      (record.replaced_by === null || typeof record.replaced_by === 'string')
    );
  }

  private async withStorageLock<Result>(
    operation: () => Promise<Result>,
  ): Promise<Result> {
    const result = this.storageQueue.then(operation, operation);
    this.storageQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}
