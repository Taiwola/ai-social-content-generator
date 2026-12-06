import { Injectable } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import type { PendingAuthorization } from '../../modules/auth/entities/pending-authorization.entity';
import type { PendingAuthorizationStorage } from './pending-authorization-storage.interface';

@Injectable()
export class JsonPendingAuthorizationStorageService
  implements PendingAuthorizationStorage {
  private storageQueue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) { }

  async create(record: PendingAuthorization): Promise<void> {
    await this.withStorageLock(async () => {
      const records = await this.readPendingAuthorizations();

      if (records.some((item) => item.id === record.id)) {
        throw new Error(`Pending authorization "${record.id}" already exists`);
      }

      records.push(record);
      await this.writePendingAuthorizations(records);
    });
  }

  async findByIdAndUserId(
    id: string,
    userId: string,
  ): Promise<PendingAuthorization | null> {
    const records = await this.readPendingAuthorizations();
    return (
      records.find(
        (record) => record.id === id && record.user_id === userId,
      ) ?? null
    );
  }

  async updateByIdAndUserId<Result>(
    id: string,
    userId: string,
    update: (record: PendingAuthorization) => Result | Promise<Result>,
  ): Promise<Result | null> {
    return this.withStorageLock(async () => {
      const records = await this.readPendingAuthorizations();
      const record = records.find(
        (item) => item.id === id && item.user_id === userId,
      );

      if (!record) {
        return null;
      }

      const result = await update(record);
      await this.writePendingAuthorizations(records);
      return result;
    });
  }

  private async readPendingAuthorizations(): Promise<PendingAuthorization[]> {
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
      parsed.some((record) => !this.isPendingAuthorization(record))
    ) {
      throw new Error(
        `JSON storage file "${basename(this.filePath)}" has an invalid format`,
      );
    }

    return parsed as PendingAuthorization[];
  }

  private async writePendingAuthorizations(
    records: PendingAuthorization[],
  ): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(records, null, 2), 'utf8');
  }

  private isPendingAuthorization(
    value: unknown,
  ): value is PendingAuthorization {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return false;
    }

    const record = value as Partial<PendingAuthorization>;
    return (
      typeof record.id === 'string' &&
      typeof record.user_id === 'string' &&
      typeof record.client_id === 'string' &&
      typeof record.redirect_uri === 'string' &&
      Array.isArray(record.scope) &&
      record.scope.every((scope) => typeof scope === 'string') &&
      typeof record.state === 'string' &&
      typeof record.code_challenge === 'string' &&
      record.code_challenge_method === 'S256' &&
      typeof record.created_at === 'string' &&
      Number.isFinite(Date.parse(record.created_at)) &&
      typeof record.expires_at === 'string' &&
      Number.isFinite(Date.parse(record.expires_at)) &&
      (record.status === 'pending' ||
        record.status === 'approved' ||
        record.status === 'denied') &&
      (record.decided_at === null ||
        (typeof record.decided_at === 'string' &&
          Number.isFinite(Date.parse(record.decided_at))))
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
