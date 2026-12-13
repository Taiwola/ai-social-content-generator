import { Injectable } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import type { AccessToken } from '../../modules/auth/entities/token.entity';
import type { AccessTokenStorage } from './access-token-storage.interface';

@Injectable()
export class JsonAccessTokenStorageService implements AccessTokenStorage {
  private storageQueue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async findAccessTokenByHash(tokenHash: string): Promise<AccessToken | null> {
    return this.withStorageLock(async () => {
      const records = await this.readAccessTokens();
      return records.find((record) => record.token_hash === tokenHash) ?? null;
    });
  }

  async updateAccessTokens<Result>(
    update: (records: AccessToken[]) => Result | Promise<Result>,
  ): Promise<Result> {
    return this.withStorageLock(async () => {
      const records = await this.readAccessTokens();
      const result = await update(records);

      await mkdir(dirname(this.filePath), { recursive: true });
      await writeFile(this.filePath, JSON.stringify(records, null, 2), 'utf8');

      return result;
    });
  }

  async revokeAccessToken(tokenHash: string, clientId: string): Promise<boolean> {
    return this.withStorageLock(async () => {
      const records = await this.readAccessTokens();
      const tokenIndex = records.findIndex((record) => record.token_hash === tokenHash && record.client_id === clientId);

      if (tokenIndex === -1) {
        return false;
      }
      records[tokenIndex].revoked_at = new Date().toISOString();

      await mkdir(dirname(this.filePath), { recursive: true });
      await writeFile(this.filePath, JSON.stringify(records, null, 2), 'utf8');
      return true;
    });
  }

  private async readAccessTokens(): Promise<AccessToken[]> {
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
      parsed.some((record) => !this.isAccessToken(record))
    ) {
      throw new Error(
        `JSON storage file "${basename(this.filePath)}" has an invalid format`,
      );
    }

    return parsed as AccessToken[];
  }

  private isAccessToken(value: unknown): value is AccessToken {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return false;
    }

    const record = value as Partial<AccessToken>;
    return (
      typeof record.id === 'string' &&
      typeof record.token_hash === 'string' &&
      typeof record.client_id === 'string' &&
      typeof record.user_id === 'string' &&
      Array.isArray(record.scope) &&
      record.scope.every((scope) => typeof scope === 'string') &&
      typeof record.issued_at === 'string' &&
      Number.isFinite(Date.parse(record.issued_at)) &&
      typeof record.expires_at === 'string' &&
      Number.isFinite(Date.parse(record.expires_at)) &&
      (record.revoked_at === null ||
        (typeof record.revoked_at === 'string' &&
          Number.isFinite(Date.parse(record.revoked_at))))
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
