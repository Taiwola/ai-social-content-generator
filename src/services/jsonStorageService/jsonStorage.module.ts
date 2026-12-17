import { Module } from '@nestjs/common';
import { join } from 'node:path';

import { AUTHORIZATION_CODE_STORAGE } from './authorization-code-storage.interface';
import { JsonStorageService } from './jsonStorage.service';
import { PENDING_AUTHORIZATION_STORAGE } from './pending-authorization-storage.interface';
import { JsonPendingAuthorizationStorageService } from './json-pending-authorization-storage.service';
import { REFRESH_TOKEN_STORAGE } from './refresh-token-storage.interface';
import { JsonRefreshTokenStorageService } from './json-refresh-token-storage.service';

export const AUTH_STORAGE_PATH = 'AUTH_STORAGE_PATH';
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
    PENDING_AUTHORIZATION_STORAGE,
    REFRESH_TOKEN_STORAGE,
  ],
})
export class JsonStorageModule { }
