import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { AUTHORIZATION_CODE_STORAGE } from './authorization-code-storage.interface';
import { JsonStorageService } from './jsonStorage.service';

export const AUTH_STORAGE_PATH = 'AUTH_STORAGE_PATH';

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
  ],
  exports: [AUTHORIZATION_CODE_STORAGE],
})
export class JsonStorageModule {}
