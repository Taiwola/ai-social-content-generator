import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AuthModule } from './auth.module';
import { REFRESH_TOKEN_STORAGE_PATH } from '../../services/jsonStorageService/jsonStorage.module';
import { ServicesModule } from '../../services/services.module';

describe('Auth integration environment', () => {
  let app: INestApplication | undefined;
  let temporaryDirectory: string | undefined;

  beforeAll(async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'auth-integration-'));
    const refreshTokenStoragePath = join(
      temporaryDirectory,
      'refresh-tokens.json',
    );

    const testingModule: TestingModule = await Test.createTestingModule({
      imports: [AuthModule, ServicesModule],
    })
      .overrideProvider(REFRESH_TOKEN_STORAGE_PATH)
      .useValue(refreshTokenStoragePath)
      .compile();

    app = testingModule.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (temporaryDirectory) {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it('initializes the AuthModule with isolated refresh-token storage', () => {
    expect(app).toBeDefined();
  });
});
