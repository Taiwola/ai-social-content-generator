import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  CreateAuthDto,
  CreateAuthorizationCodeDto,
} from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { AuthorizationCode } from './entities/auth.entity';

const AUTHORIZATION_CODE_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class AuthService {
  private storageQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly authorizationCodesFilePath = join(
      process.cwd(),
      '.temp',
      'authorization-codes.json',
    ),
  ) {}

  create(createAuthDto: CreateAuthDto) {
    return 'This action adds a new auth';
  }

  findAll() {
    return `This action returns all auth`;
  }

  findOne(id: number) {
    return `This action returns a #${id} auth`;
  }

  update(id: number, updateAuthDto: UpdateAuthDto) {
    return `This action updates a #${id} auth`;
  }

  remove(id: number) {
    return `This action removes a #${id} auth`;
  }

  generateCodeVerifier(): string {
    return randomBytes(32).toString('base64url');
  }

  generateCodeChallenge(verifier: string): string {
    return createHash('sha256').update(verifier).digest('base64url');
  }

  async createAuthorizationCode(
    input: CreateAuthorizationCodeDto,
  ): Promise<{ code: string; expires_at: string }> {
    this.validateAuthorizationRequest(input);

    const code = randomBytes(32).toString('base64url');
    const record: AuthorizationCode = {
      id: randomUUID(),
      code_hash: this.hashAuthorizationCode(code),
      client_id: input.client_id,
      user_id: input.user_id,
      code_challenge: input.code_challenge,
      code_challenge_method: 'S256',
      expires_at: new Date(
        Date.now() + AUTHORIZATION_CODE_TTL_MS,
      ).toISOString(),
      used_at: null,
    };

    await this.withStorageLock(async () => {
      const records = await this.readAuthorizationCodes();
      records.push(record);
      await this.writeAuthorizationCodes(records);
    });

    return { code, expires_at: record.expires_at };
  }

  async redeemAuthorizationCode(
    code: string,
    verifier: string,
  ): Promise<AuthorizationCode> {
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(code)) {
      throw new BadRequestException('Invalid authorization code');
    }

    if (
      typeof verifier !== 'string' ||
      verifier.length < 43 ||
      verifier.length > 128 ||
      !/^[A-Za-z0-9._~-]+$/.test(verifier)
    ) {
      throw new BadRequestException('Invalid code verifier');
    }

    return this.withStorageLock(async () => {
      const records = await this.readAuthorizationCodes();
      const codeHash = this.hashAuthorizationCode(code);
      const record = records.find((item) => item.code_hash === codeHash);

      if (
        !record ||
        record.used_at !== null ||
        Date.parse(record.expires_at) <= Date.now()
      ) {
        throw new BadRequestException(
          'Authorization code is invalid, expired, or already used',
        );
      }

      if (this.generateCodeChallenge(verifier) !== record.code_challenge) {
        throw new BadRequestException('Invalid code verifier');
      }

      record.used_at = new Date().toISOString();
      await this.writeAuthorizationCodes(records);
      return record;
    });
  }

  private validateAuthorizationRequest(
    input: CreateAuthorizationCodeDto,
  ): void {
    if (
      !input ||
      typeof input !== 'object' ||
      typeof input.client_id !== 'string' ||
      input.client_id.trim().length === 0 ||
      typeof input.user_id !== 'string' ||
      input.user_id.trim().length === 0
    ) {
      throw new BadRequestException('client_id and user_id are required');
    }

    if (input.code_challenge_method !== 'S256') {
      throw new BadRequestException('Invalid code challenge method');
    }

    if (
      typeof input.code_challenge !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(input.code_challenge)
    ) {
      throw new BadRequestException('Invalid code challenge');
    }
  }

  private hashAuthorizationCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  private async readAuthorizationCodes(): Promise<AuthorizationCode[]> {
    try {
      const contents = await readFile(this.authorizationCodesFilePath, 'utf8');
      const parsed: unknown = JSON.parse(contents);

      if (
        !Array.isArray(parsed) ||
        !parsed.every((record) => this.isAuthorizationCode(record))
      ) {
        throw new Error('Authorization code file has an invalid format');
      }

      return parsed;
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

  private async writeAuthorizationCodes(
    records: AuthorizationCode[],
  ): Promise<void> {
    await mkdir(dirname(this.authorizationCodesFilePath), { recursive: true });
    await writeFile(
      this.authorizationCodesFilePath,
      JSON.stringify(records, null, 2),
      'utf8',
    );
  }

  private async withStorageLock<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.storageQueue.then(operation, operation);
    this.storageQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}
