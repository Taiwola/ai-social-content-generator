import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { ACCESS_TOKEN_STORAGE } from './access-token-storage.interface';
import { AUTHORIZATION_CODE_STORAGE } from './authorization-code-storage.interface';
import { JsonAccessTokenStorageService } from './json-access-token-storage.service';
import { JsonStorageService } from './jsonStorage.service';
import { PENDING_AUTHORIZATION_STORAGE } from './pending-authorization-storage.interface';
import { JsonPendingAuthorizationStorageService } from './json-pending-authorization-storage.service';
import { REFRESH_TOKEN_STORAGE } from './refresh-token-storage.interface';
import { JsonRefreshTokenStorageService } from './json-refresh-token-storage.service';

export const AUTH_STORAGE_PATH = 'AUTH_STORAGE_PATH';
export const ACCESS_TOKEN_STORAGE_PATH = 'ACCESS_TOKEN_STORAGE_PATH';
export const PENDING_AUTHORIZATION_STORAGE_PATH =
  'PENDING_AUTHORIZATION_STORAGE_PATH';
export const REFRESH_TOKEN_STORAGE_PATH = 'REFRESH_TOKEN_STORAGE_PATH';

@Module({
  providers: [
    {
      provide: AUTH_STORAGE_PATH,
      useValue: join(process.cwd(), '.temp', 'authorization-codes.json'),
    },
    {
      provide: JsonStorageService,
      useFactory: (storagePath: string) => new JsonStorageService(storagePath),
      inject: [AUTH_STORAGE_PATH],
    },
    {
      provide: AUTHORIZATION_CODE_STORAGE,
      useExisting: JsonStorageService,
    },
    {
      provide: ACCESS_TOKEN_STORAGE_PATH,
      useValue: join(process.cwd(), '.temp', 'access-tokens.json'),
    },
    {
      provide: JsonAccessTokenStorageService,
      useFactory: (storagePath: string) =>
        new JsonAccessTokenStorageService(storagePath),
      inject: [ACCESS_TOKEN_STORAGE_PATH],
    },
    {
      provide: ACCESS_TOKEN_STORAGE,
      useExisting: JsonAccessTokenStorageService,
    },
    {
      provide: PENDING_AUTHORIZATION_STORAGE_PATH,
      useValue: join(process.cwd(), '.temp', 'pending-authorizations.json'),
    },
    {
      provide: JsonPendingAuthorizationStorageService,
      useFactory: (storagePath: string) =>
        new JsonPendingAuthorizationStorageService(storagePath),
      inject: [PENDING_AUTHORIZATION_STORAGE_PATH],
    },
    {
      provide: PENDING_AUTHORIZATION_STORAGE,
      useExisting: JsonPendingAuthorizationStorageService,
    },
    {
      provide: REFRESH_TOKEN_STORAGE_PATH,
      useValue: join(process.cwd(), '.temp', 'refresh-tokens.json'),
    },
    {
      provide: JsonRefreshTokenStorageService,
      useFactory: (storagePath: string) =>
        new JsonRefreshTokenStorageService(storagePath),
      inject: [REFRESH_TOKEN_STORAGE_PATH],
    },
    {
      provide: REFRESH_TOKEN_STORAGE,
      useExisting: JsonRefreshTokenStorageService,
    },
  ],
  exports: [
    AUTHORIZATION_CODE_STORAGE,
    ACCESS_TOKEN_STORAGE,
    PENDING_AUTHORIZATION_STORAGE,
    REFRESH_TOKEN_STORAGE,
  ],
})
export class JsonStorageModule {}
