import { Injectable } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import type { AuthorizationCode } from '../../modules/auth/entities/auth.entity';
import type { AuthorizationCodeStorage } from './authorization-code-storage.interface';

@Injectable()
export class JsonStorageService implements AuthorizationCodeStorage {
  private storageQueue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async updateAuthorizationCodes<Result>(
    update: (records: AuthorizationCode[]) => Result | Promise<Result>,
  ): Promise<Result> {
    return this.withStorageLock(async () => {
      const records = await this.readAuthorizationCodes();
      const result = await update(records);

      await mkdir(dirname(this.filePath), { recursive: true });
      await writeFile(this.filePath, JSON.stringify(records, null, 2), 'utf8');

      return result;
    });
  }

  private async readAuthorizationCodes(): Promise<AuthorizationCode[]> {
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
      parsed.some((record) => !this.isAuthorizationCode(record))
    ) {
      throw new Error(
        `JSON storage file "${basename(this.filePath)}" has an invalid format`,
      );
    }

    return parsed as AuthorizationCode[];
  }

  private isAuthorizationCode(value: unknown): value is AuthorizationCode {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return false;
    }

    const record = value as Partial<AuthorizationCode>;
    return (
      typeof record.id === 'string' &&
      typeof record.code_hash === 'string' &&
      typeof record.client_id === 'string' &&
      typeof record.user_id === 'string' &&
      typeof record.code_challenge === 'string' &&
      record.code_challenge_method === 'S256' &&
      typeof record.expires_at === 'string' &&
      Number.isFinite(Date.parse(record.expires_at)) &&
      (typeof record.used_at === 'string' || record.used_at === null)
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
